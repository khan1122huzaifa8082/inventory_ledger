from django.db import models
from django.contrib.auth.models import User
from simple_history.models import HistoricalRecords

class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    history = HistoricalRecords()

    def __str__(self):
        return self.name

class Product(models.Model):
    name = models.CharField(max_length=200, unique=True)
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name='products')
    # Free-text note so near-identical products stay distinguishable
    # (e.g. "Table napkin" vs "Bathroom roll" vs "Premium / CEO tissue").
    description = models.CharField(max_length=255, blank=True, default='')
    quantity = models.IntegerField(default=0)
    low_stock_threshold = models.IntegerField(default=10)
    history = HistoricalRecords()

    def __str__(self):
        return self.name

class Transaction(models.Model):
    TRANSACTION_TYPES = (
        ('IN', 'Stock-In'),
        ('OUT', 'Stock-Out'),
    )
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='transactions')
    transaction_type = models.CharField(max_length=3, choices=TRANSACTION_TYPES)
    quantity = models.PositiveIntegerField()
    # Person or Department taking the item (left blank for Stock-In)
    person = models.CharField(max_length=100, blank=True, null=True)
    # Optional reason/purpose for the transaction (mainly used for Stock-Out)
    reason = models.CharField(max_length=255, blank=True, null=True)
    date = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    history = HistoricalRecords()

    def __str__(self):
        return f"{self.transaction_type} - {self.product.name} ({self.quantity})"