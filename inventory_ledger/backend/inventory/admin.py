from django.contrib import admin
from simple_history.admin import SimpleHistoryAdmin
from .models import Category, Product, Transaction

@admin.register(Category)
class CategoryAdmin(SimpleHistoryAdmin):
    list_display = ('id', 'name')
    search_fields = ('name',)

@admin.register(Product)
class ProductAdmin(SimpleHistoryAdmin):
    list_display = ('id', 'name', 'category', 'quantity', 'low_stock_threshold')
    list_filter = ('category',)
    search_fields = ('name', 'category__name')

@admin.register(Transaction)
class TransactionAdmin(SimpleHistoryAdmin):
    list_display = ('id', 'transaction_type', 'product', 'quantity', 'person', 'date', 'created_by')
    list_filter = ('transaction_type', 'date')
    search_fields = ('product__name', 'person', 'created_by__username')
    readonly_fields = ('date',)