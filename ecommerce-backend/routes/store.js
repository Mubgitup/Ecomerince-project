import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import {
  createProductVariant,
  listCategoryProductAttributes,
  listProductAttributes,
  listProductVariants,
  saveProductAttribute,
  updateProductVariant
} from '../controllers/productCatalogController.js';
import { adjustProductVariantInventory, cancelManagedStockSubscription, listStockNotificationManagement, getBackInStockHistory, retryStockNotificationDelivery } from '../controllers/stockNotificationController.js';
import { uploadProductImage, validateUploadedImage } from '../middleware/upload.js';
import {
  listStoreProducts,
  getStoreProduct,
  getStoreProductHistory,
  createStoreProduct,
  updateStoreProduct,
  deleteStoreProduct,
  listPriceChangeRequests,
  proposePriceChange,
  reviewPriceChange,
  listInventoryAndMovements,
  adjustInventory,
  notifyStockShortage,
  listCategories,
  createCategory
} from '../controllers/storeController.js';

const router = express.Router();

function handleUpload(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return validateUploadedImage(req, res, next);
  }
  return uploadProductImage.single('imageFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid image upload.' });
    }
    return validateUploadedImage(req, res, next);
  });
}

router.get('/categories', requirePermission('products.read', 'inventory.read'), listCategories);
router.post('/categories', requirePermission('products.write'), createCategory);

router.get('/attributes', requirePermission('products.read', 'inventory.read'), listProductAttributes);
router.post('/attributes', requirePermission('products.write'), saveProductAttribute);
router.put('/attributes/:id', requirePermission('products.write'), saveProductAttribute);
router.get('/categories/:categoryId/attributes', requirePermission('products.read', 'inventory.read'), listCategoryProductAttributes);
router.get('/products/:productId/variants', requirePermission('products.read', 'inventory.read'), listProductVariants);
router.post('/products/:productId/variants', requirePermission('products.write'), createProductVariant);
router.put('/variants/:variantId', requirePermission('products.write'), updateProductVariant);
router.put('/variants/:variantId/inventory', requirePermission('inventory.adjust'), adjustProductVariantInventory);
router.get('/stock-notifications', requirePermission('inventory.notifications.manage'), listStockNotificationManagement);
router.delete('/stock-notifications/:subscriptionId', requirePermission('inventory.notifications.manage'), cancelManagedStockSubscription);
router.get('/stock-notifications/history', requirePermission('inventory.notifications.manage'), getBackInStockHistory);
router.post('/stock-notifications/deliveries/:deliveryId/retry', requirePermission('inventory.notifications.manage'), retryStockNotificationDelivery);

router.get('/products', requirePermission('products.read', 'inventory.read'), listStoreProducts);
router.get('/products/:id', requirePermission('products.read', 'inventory.read'), getStoreProduct);
router.get('/products/:id/history', requirePermission('products.read', 'inventory.read'), getStoreProductHistory);
router.post('/products', requirePermission('products.write'), handleUpload, createStoreProduct);
router.put('/products/:id', requirePermission('products.write'), handleUpload, updateStoreProduct);
router.delete('/products/:id', requirePermission('products.delete'), deleteStoreProduct);

router.get('/pricing', requirePermission('prices.propose', 'prices.approve', 'prices.override', 'products.read'), listPriceChangeRequests);
router.post('/pricing/propose', requirePermission('prices.propose', 'prices.approve', 'prices.override'), proposePriceChange);
router.post('/pricing/:id/review', requirePermission('prices.approve', 'prices.override'), reviewPriceChange);

router.get('/inventory', requirePermission('inventory.read', 'products.read'), listInventoryAndMovements);
router.put('/inventory/:id', requirePermission('inventory.adjust'), adjustInventory);
router.post('/inventory/:id/notify-shortage', requirePermission('inventory.read', 'orders.manage'), notifyStockShortage);

export default router;
