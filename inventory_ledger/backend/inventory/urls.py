from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CategoryViewSet, ProductViewSet, TransactionViewSet, MonthlyReportView

router = DefaultRouter()
router.register(r'categories', CategoryViewSet)
router.register(r'products', ProductViewSet)
router.register(r'transactions', TransactionViewSet)

urlpatterns = [
    path('reports/monthly/', MonthlyReportView.as_view(), name='monthly-report'),
    path('', include(router.urls)),
]