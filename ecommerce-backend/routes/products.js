import express from 'express';
import { Category, Product } from '../models/index.js';

const router = express.Router();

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

    const where = { isActive: true };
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
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });

    if (search) {
      const lowerCaseSearch = search.toLowerCase();
      products = products.filter((product) => {
        const nameMatch = product.name.toLowerCase().includes(lowerCaseSearch);
        const descMatch = (product.description || '').toLowerCase().includes(lowerCaseSearch);
        const keywordsMatch = product.keywords.some((keyword) =>
          keyword.toLowerCase().includes(lowerCaseSearch)
        );
        return nameMatch || descMatch || keywordsMatch;
      });
    }

    return res.json(products);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOne({
      where: { id: req.params.id, isActive: true },
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    return res.json(product);
  } catch (err) {
    return next(err);
  }
});

export default router;
