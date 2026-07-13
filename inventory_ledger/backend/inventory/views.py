from datetime import datetime, timedelta
from django.db import transaction as db_transaction
from django.db.models import Sum, Q
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from rest_framework.response import Response
from .models import Category, Product, Transaction
from .serializers import CategorySerializer, ProductSerializer, TransactionSerializer

class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category').all().order_by('name')
    serializer_class = ProductSerializer

class TransactionPagination(PageNumberPagination):
    """Server-side paging so the ledger never ships the full history at once.

    Only applied to transactions; products/categories stay unpaginated because
    the pickers and dashboard need the complete lists.
    """
    page_size = 25
    page_size_query_param = 'page_size'
    max_page_size = 1000


class TransactionViewSet(viewsets.ModelViewSet):
    queryset = Transaction.objects.select_related('product', 'product__category').all().order_by('-date')
    serializer_class = TransactionSerializer
    pagination_class = TransactionPagination

    def get_queryset(self):
        qs = Transaction.objects.select_related('product', 'product__category').order_by('-date')
        params = self.request.query_params

        transaction_type = params.get('transaction_type')
        if transaction_type in ('IN', 'OUT'):
            qs = qs.filter(transaction_type=transaction_type)

        product = params.get('product')
        if product:
            qs = qs.filter(product_id=product)

        category = params.get('category')
        if category:
            qs = qs.filter(product__category_id=category)

        # Inclusive calendar-date range (YYYY-MM-DD), timezone-agnostic.
        date_from = params.get('date_from')
        if date_from:
            qs = qs.filter(date__date__gte=date_from)
        date_to = params.get('date_to')
        if date_to:
            qs = qs.filter(date__date__lte=date_to)

        return qs

    @staticmethod
    def _apply_delta(product_id, transaction_type, quantity):
        """Apply a signed quantity change to a product's on-hand total.

        Runs inside the caller's atomic() block. The row is locked with
        select_for_update() so the read-check-write below can't race with a
        concurrent transaction on the same product (lost updates / overselling).
        """
        product = Product.objects.select_for_update().get(pk=product_id)
        new_quantity = product.quantity + (quantity if transaction_type == 'IN' else -quantity)
        if new_quantity < 0:
            raise ValidationError(
                f"Cannot dispatch {quantity} of '{product.name}'. "
                f"Only {product.quantity} in stock."
            )
        product.quantity = new_quantity
        product.save(update_fields=['quantity'])

    def perform_create(self, serializer):
        with db_transaction.atomic():
            transaction = serializer.save(created_by=self.request.user)
            self._apply_delta(
                transaction.product_id,
                transaction.transaction_type,
                transaction.quantity,
            )

    @action(detail=False, methods=['post'], url_path='bulk')
    def bulk_create(self, request):
        """Create many transactions in a single all-or-nothing DB transaction.

        Used by the Stock-In / Stock-Out multi-row forms (and later the file
        import). If any row is invalid or would oversell, the whole batch rolls
        back so on-hand totals never end up half-applied. The failing row is
        reported by its 1-based position.
        """
        items = request.data.get('transactions')
        if not isinstance(items, list) or not items:
            raise ValidationError({'transactions': 'Provide a non-empty list of transactions.'})

        created = []
        with db_transaction.atomic():
            for index, item in enumerate(items, start=1):
                serializer = self.get_serializer(data=item)
                if not serializer.is_valid():
                    raise ValidationError({'row': index, 'errors': serializer.errors})
                transaction = serializer.save(created_by=request.user)
                try:
                    self._apply_delta(
                        transaction.product_id,
                        transaction.transaction_type,
                        transaction.quantity,
                    )
                except ValidationError as exc:
                    raise ValidationError({'row': index, 'errors': exc.detail})
                created.append(serializer.data)

        return Response(created, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        # Capture the pre-save effect so we can reverse it before applying the new one.
        old_product_id = serializer.instance.product_id
        old_type = serializer.instance.transaction_type
        old_quantity = serializer.instance.quantity

        with db_transaction.atomic():
            # Reverse the original effect, then apply the updated one. Both run
            # under row locks so totals stay consistent under concurrency.
            reverse_type = 'OUT' if old_type == 'IN' else 'IN'
            self._apply_delta(old_product_id, reverse_type, old_quantity)

            transaction = serializer.save()
            self._apply_delta(
                transaction.product_id,
                transaction.transaction_type,
                transaction.quantity,
            )

    def perform_destroy(self, instance):
        with db_transaction.atomic():
            reverse_type = 'OUT' if instance.transaction_type == 'IN' else 'IN'
            self._apply_delta(instance.product_id, reverse_type, instance.quantity)
            instance.delete()


class MonthlyReportView(APIView):
    """Opening/in/out/closing stock per product for a given calendar month.

    Quantity only ever moves through Transaction rows, so opening stock for
    any date is fully reconstructable as sum(IN) - sum(OUT) before that date.
    """

    @staticmethod
    def _aggregate_by_product(queryset):
        """Return {product_id: {'in_total': x, 'out_total': y}} in a single query.

        Replaces the previous two-queries-per-product approach, which issued
        2N queries for N products.
        """
        rows = queryset.values('product').annotate(
            in_total=Sum('quantity', filter=Q(transaction_type='IN')),
            out_total=Sum('quantity', filter=Q(transaction_type='OUT')),
        )
        return {row['product']: row for row in rows}

    def get(self, request):
        # Preferred: an explicit inclusive date range (?date_from&date_to,
        # YYYY-MM-DD). Falls back to a calendar month (?year&month), then to
        # the current month.
        period_start = period_end = None
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        if date_from and date_to:
            try:
                start = datetime.strptime(date_from, '%Y-%m-%d')
                end = datetime.strptime(date_to, '%Y-%m-%d')
                if start <= end:
                    period_start = timezone.make_aware(start)
                    period_end = timezone.make_aware(end) + timedelta(days=1)
            except ValueError:
                pass  # malformed dates → fall back to month mode

        try:
            year = int(request.query_params.get('year'))
            month = int(request.query_params.get('month'))
            if not (1 <= month <= 12):
                raise ValueError
        except (TypeError, ValueError):
            today = timezone.localdate()
            year, month = today.year, today.month

        if period_start is None:
            period_start = timezone.make_aware(datetime(year, month, 1))
            if month == 12:
                period_end = timezone.make_aware(datetime(year + 1, 1, 1))
            else:
                period_end = timezone.make_aware(datetime(year, month + 1, 1))

        products = Product.objects.select_related('category').order_by('category__name', 'name')
        category_id = request.query_params.get('category')
        if category_id:
            products = products.filter(category_id=category_id)

        # Two aggregate queries total (before-period and during-period), each
        # grouped by product, instead of two queries per product.
        before_qs = Transaction.objects.filter(date__lt=period_start)
        during_qs = Transaction.objects.filter(date__gte=period_start, date__lt=period_end)
        if category_id:
            before_qs = before_qs.filter(product__category_id=category_id)
            during_qs = during_qs.filter(product__category_id=category_id)

        before = self._aggregate_by_product(before_qs)
        during = self._aggregate_by_product(during_qs)

        categories = {}
        for product in products:
            b = before.get(product.id, {})
            d = during.get(product.id, {})
            opening_stock = (b.get('in_total') or 0) - (b.get('out_total') or 0)
            stock_in = d.get('in_total') or 0
            stock_out = d.get('out_total') or 0

            entry = {
                'product_id': product.id,
                'product_name': product.name,
                'opening_stock': opening_stock,
                'stock_in': stock_in,
                'stock_out': stock_out,
                'closing_stock': opening_stock + stock_in - stock_out,
            }
            categories.setdefault(product.category.name, []).append(entry)

        return Response({
            'year': year,
            'month': month,
            # The effective inclusive period, whether from an explicit range
            # or derived from the month.
            'date_from': period_start.date().isoformat(),
            'date_to': (period_end - timedelta(days=1)).date().isoformat(),
            'categories': [
                {'category': name, 'products': items} for name, items in categories.items()
            ],
        })
