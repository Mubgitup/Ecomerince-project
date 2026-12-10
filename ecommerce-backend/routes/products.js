import express from 'express';
import { Op } from 'sequelize';
import { Category, Product, ProductAttribute, ProductVariant } from '../models/index.js';
import { presentProduct } from '../services/productPresentation.js';

const router = express.Router();

const productIncludes = [
  {
    model: Category,
    as: 'category',
    attributes: ['id', 'name', 'slug'],
    include: [{ model: ProductAttribute, as: 'productAttributes', through: { attributes: ['isRequired', 'sortOrder'] } }]
  },
  { model: ProductVariant, as: 'variants', where: { isActive: true }, required: false }
];

router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Category.findAll();
    res.json(categories);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : '';
    const inStockOnly = req.query.inStockOnly === 'true';

    const where = {
      isActive: true,
      availabilityStatus: { [Op.ne]: 'Inactive' }
    };

    if (categorySlug) {
      const cat = await Category.findOne({ where: { slug: categorySlug } });
      if (cat) {
        where.categoryId = cat.id;
      } else {
        return res.json([]);
      }
    }

    let products = await Product.findAll({
      where,
      include: productIncludes
    });

    if (search) {
      const lowerCaseSearch = search.toLowerCase();
      products = products.filter((product) => {
        const nameMatch = product.name.toLowerCase().includes(lowerCaseSearch);
        const brandMatch = (product.brand || '').toLowerCase().includes(lowerCaseSearch);
        const descMatch = (product.description || '').toLowerCase().includes(lowerCaseSearch);
        const keywordsMatch = product.keywords.some((keyword) =>
          keyword.toLowerCase().includes(lowerCaseSearch)
        );
        return nameMatch || brandMatch || descMatch || keywordsMatch;
      });
    }

    products = products.map(presentProduct);
    if (inStockOnly) products = products.filter((product) => product.stockQuantity > 0);
    const effectivePrice = (p) => p.priceCents;

    if (sort === 'price_asc') {
      products.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    } else if (sort === 'price_desc') {
      products.sort((a, b) => effectivePrice(b) - effectivePrice(a));
    } else if (sort === 'rating') {
      products.sort((a, b) => (b.rating?.stars || 0) - (a.rating?.stars || 0));
    } else if (sort === 'newest') {
      products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return res.json(products);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/related', async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const related = await Product.findAll({
      where: {
        id: { [Op.ne]: product.id },
        isActive: true,
        ...(product.categoryId ? { categoryId: product.categoryId } : {})
      },
      include: productIncludes,
      limit: 4
    });
    return res.json(related.map(presentProduct));
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOne({
      where: { id: req.params.id, isActive: true },
      include: productIncludes
    });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    return res.json(presentProduct(product));
  } catch (err) {
    return next(err);
  }
});

export default router;
