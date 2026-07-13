from rest_framework import serializers
from .models import Category, Product, Transaction

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.ReadOnlyField(source='category.name')

    class Meta:
        model = Product
        fields = '__all__'

class TransactionSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    category_name = serializers.ReadOnlyField(source='product.category.name')
    created_by_username = serializers.ReadOnlyField(source='created_by.username')

    class Meta:
        model = Transaction
        fields = '__all__'
        read_only_fields = ('created_by', 'date')

    def validate_quantity(self, value):
        # PositiveIntegerField permits 0; a zero-quantity movement is meaningless.
        if value <= 0:
            raise serializers.ValidationError('Quantity must be greater than zero.')
        return value