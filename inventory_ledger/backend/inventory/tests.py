from django.contrib.auth.models import User
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection
from rest_framework.test import APIClient

from .models import Category, Product, Transaction


class TransactionStockTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('mgr', password='pw')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.category = Category.objects.create(name='Tissues')
        self.product = Product.objects.create(name='Table Tissue', category=self.category, quantity=0)

    def test_stock_in_increases_quantity(self):
        res = self.client.post('/api/transactions/', {
            'product': self.product.id, 'transaction_type': 'IN', 'quantity': 5,
        })
        self.assertEqual(res.status_code, 201, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 5)

    def test_stock_out_decreases_quantity(self):
        self.product.quantity = 10
        self.product.save()
        res = self.client.post('/api/transactions/', {
            'product': self.product.id, 'transaction_type': 'OUT', 'quantity': 4, 'person': 'CEO',
        })
        self.assertEqual(res.status_code, 201, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 6)

    def test_oversell_is_rejected_and_quantity_unchanged(self):
        self.product.quantity = 3
        self.product.save()
        res = self.client.post('/api/transactions/', {
            'product': self.product.id, 'transaction_type': 'OUT', 'quantity': 10, 'person': 'CEO',
        })
        self.assertEqual(res.status_code, 400, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 3)
        # The transaction row must not have been persisted either.
        self.assertEqual(Transaction.objects.count(), 0)

    def test_zero_quantity_is_rejected(self):
        res = self.client.post('/api/transactions/', {
            'product': self.product.id, 'transaction_type': 'IN', 'quantity': 0,
        })
        self.assertEqual(res.status_code, 400, res.content)

    def test_edit_transaction_reverses_and_reapplies(self):
        self.product.quantity = 0
        self.product.save()
        tx = Transaction.objects.create(product=self.product, transaction_type='IN', quantity=5)
        self.product.quantity = 5
        self.product.save()
        # Correcting a mistaken 5 -> 8 should net +3 on hand.
        res = self.client.patch(f'/api/transactions/{tx.id}/', {'quantity': 8})
        self.assertEqual(res.status_code, 200, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 8)

    def test_edit_flip_in_to_out_rejected_when_it_would_oversell(self):
        # A mistaken Stock-In of 5 (product now at 5). Flipping it to Stock-Out
        # would need to reverse +5 (->0) then remove 5 more (->-5): must reject.
        self.product.quantity = 0
        self.product.save()
        tx = Transaction.objects.create(product=self.product, transaction_type='IN', quantity=5)
        self.product.quantity = 5
        self.product.save()
        res = self.client.patch(f'/api/transactions/{tx.id}/', {'transaction_type': 'OUT'})
        self.assertEqual(res.status_code, 400, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 5)  # unchanged
        tx.refresh_from_db()
        self.assertEqual(tx.transaction_type, 'IN')  # not flipped

    def test_delete_transaction_reverses_effect(self):
        self.product.quantity = 0
        self.product.save()
        tx = Transaction.objects.create(product=self.product, transaction_type='IN', quantity=5)
        self.product.quantity = 5
        self.product.save()
        res = self.client.delete(f'/api/transactions/{tx.id}/')
        self.assertEqual(res.status_code, 204, res.content)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 0)


class ProductDescriptionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('mgr', password='pw')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.category = Category.objects.create(name='Tissues')

    def test_create_and_read_description(self):
        res = self.client.post('/api/products/', {
            'name': 'Premium Tissue', 'category': self.category.id,
            'description': 'CEO office only', 'low_stock_threshold': 5,
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.data['description'], 'CEO office only')

    def test_update_description(self):
        p = Product.objects.create(name='Table Tissue', category=self.category)
        res = self.client.patch(f'/api/products/{p.id}/', {'description': 'Dining hall napkins'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        p.refresh_from_db()
        self.assertEqual(p.description, 'Dining hall napkins')

    def test_description_defaults_to_blank(self):
        p = Product.objects.create(name='Bathroom Tissue', category=self.category)
        self.assertEqual(p.description, '')


class BulkTransactionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('mgr', password='pw')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.category = Category.objects.create(name='Tissues')
        self.a = Product.objects.create(name='Table Tissue', category=self.category, quantity=0)
        self.b = Product.objects.create(name='Bathroom Tissue', category=self.category, quantity=0)

    def test_bulk_applies_all_rows(self):
        res = self.client.post('/api/transactions/bulk/', {
            'transactions': [
                {'product': self.a.id, 'transaction_type': 'IN', 'quantity': 5},
                {'product': self.b.id, 'transaction_type': 'IN', 'quantity': 7},
            ],
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        self.assertEqual(self.a.quantity, 5)
        self.assertEqual(self.b.quantity, 7)

    def test_bulk_is_all_or_nothing(self):
        # Second row oversells -> the whole batch (including row 1) must roll back.
        res = self.client.post('/api/transactions/bulk/', {
            'transactions': [
                {'product': self.a.id, 'transaction_type': 'IN', 'quantity': 5},
                {'product': self.b.id, 'transaction_type': 'OUT', 'quantity': 99, 'person': 'CEO'},
            ],
        }, format='json')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertEqual(int(res.data.get('row')), 2)
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        self.assertEqual(self.a.quantity, 0)
        self.assertEqual(self.b.quantity, 0)
        self.assertEqual(Transaction.objects.count(), 0)

    def test_bulk_accumulates_same_product_within_batch(self):
        self.a.quantity = 10
        self.a.save()
        res = self.client.post('/api/transactions/bulk/', {
            'transactions': [
                {'product': self.a.id, 'transaction_type': 'OUT', 'quantity': 6, 'person': 'A'},
                {'product': self.a.id, 'transaction_type': 'OUT', 'quantity': 4, 'person': 'B'},
            ],
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.a.refresh_from_db()
        self.assertEqual(self.a.quantity, 0)


class TransactionFilterPaginationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('mgr', password='pw')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.cat_a = Category.objects.create(name='Tissues')
        self.cat_b = Category.objects.create(name='Hardware')
        self.p_a = Product.objects.create(name='Table Tissue', category=self.cat_a, quantity=1000)
        self.p_b = Product.objects.create(name='Screws', category=self.cat_b, quantity=1000)
        for _ in range(30):
            Transaction.objects.create(product=self.p_a, transaction_type='IN', quantity=1)
        for _ in range(10):
            Transaction.objects.create(product=self.p_b, transaction_type='OUT', quantity=1, person='Bob')

    def test_list_is_paginated(self):
        res = self.client.get('/api/transactions/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data['count'], 40)
        self.assertEqual(len(res.data['results']), 25)  # default page_size
        self.assertIsNotNone(res.data['next'])

    def test_page_size_param(self):
        res = self.client.get('/api/transactions/?page_size=5')
        self.assertEqual(len(res.data['results']), 5)
        self.assertEqual(res.data['count'], 40)

    def test_filter_by_type(self):
        res = self.client.get('/api/transactions/?transaction_type=OUT&page_size=1000')
        self.assertEqual(res.data['count'], 10)
        self.assertTrue(all(r['transaction_type'] == 'OUT' for r in res.data['results']))

    def test_filter_by_category(self):
        res = self.client.get(f'/api/transactions/?category={self.cat_a.id}&page_size=1000')
        self.assertEqual(res.data['count'], 30)

    def test_filter_by_product(self):
        res = self.client.get(f'/api/transactions/?product={self.p_b.id}&page_size=1000')
        self.assertEqual(res.data['count'], 10)


class MonthlyReportQueryCountTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('mgr', password='pw')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        cat = Category.objects.create(name='Tissues')
        # Create many products with activity so an N+1 would be obvious.
        for i in range(25):
            p = Product.objects.create(name=f'Product {i}', category=cat, quantity=0)
            Transaction.objects.create(product=p, transaction_type='IN', quantity=10)
            Transaction.objects.create(product=p, transaction_type='OUT', quantity=3)

    def test_report_accepts_explicit_date_range(self):
        # One IN of 10 well before the range, one OUT of 3 inside it.
        cat = Category.objects.get(name='Tissues')
        p = Product.objects.create(name='Range Product', category=cat, quantity=7)
        early = Transaction.objects.create(product=p, transaction_type='IN', quantity=10)
        Transaction.objects.filter(pk=early.pk).update(date='2026-05-05T10:00:00Z')
        inside = Transaction.objects.create(product=p, transaction_type='OUT', quantity=3, person='X')
        Transaction.objects.filter(pk=inside.pk).update(date='2026-06-10T10:00:00Z')

        res = self.client.get('/api/reports/monthly/?date_from=2026-06-01&date_to=2026-06-30')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data['date_from'], '2026-06-01')
        self.assertEqual(res.data['date_to'], '2026-06-30')
        row = next(
            prod for c in res.data['categories'] for prod in c['products']
            if prod['product_name'] == 'Range Product'
        )
        self.assertEqual(row['opening_stock'], 10)
        self.assertEqual(row['stock_in'], 0)
        self.assertEqual(row['stock_out'], 3)
        self.assertEqual(row['closing_stock'], 7)

    def test_report_query_count_is_constant(self):
        with CaptureQueriesContext(connection) as ctx:
            res = self.client.get('/api/reports/monthly/')
        self.assertEqual(res.status_code, 200, res.content)
        # Products query + 2 aggregate queries + a little auth overhead. The key
        # assertion is that it does NOT scale with the number of products.
        self.assertLess(
            len(ctx.captured_queries), 12,
            f"Report issued {len(ctx.captured_queries)} queries; N+1 regression?",
        )
