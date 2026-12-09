import express from 'express';
import { requireAuth, requirePasswordChanged, requirePermission } from '../middleware/auth.js';
import { uploadDeliveryEvidence, validateUploadedImage } from '../middleware/upload.js';
import {
  listDeliveryDrivers,
  listDeliveryAssignments,
  assignDeliveryDriver,
  updateDeliveryProgress,
  resendDeliveryOtp,
  confirmDeliveryWithOtp,
  customerConfirmDeliveryWithOtp,
  recordFailedDelivery,
  managerExceptionConfirmDelivery,
  createDeliveryDispute,
  listDeliveryDisputes,
  resolveDeliveryDispute
} from '../controllers/deliveryController.js';

const router = express.Router();

function handleEvidenceUpload(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return validateUploadedImage(req, res, next);
  }
  return uploadDeliveryEvidence.single('evidenceFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid delivery evidence image.' });
    }
    return validateUploadedImage(req, res, next);
  });
}

// Customer delivery receipt & dispute endpoints
router.post('/orders/:orderId/customer-confirm', requireAuth, requirePasswordChanged, customerConfirmDeliveryWithOtp);
router.post('/orders/:orderId/dispute', requireAuth, requirePasswordChanged, createDeliveryDispute);

// Staff & Management delivery endpoints
router.get('/drivers', requirePermission('delivery.assign', 'delivery.exception'), listDeliveryDrivers);
router.get('/assignments', requirePermission('delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read'), listDeliveryAssignments);
router.post('/assignments/:orderId/assign', requirePermission('delivery.assign'), assignDeliveryDriver);
router.put('/assignments/:id/progress', requirePermission('delivery.execute', 'delivery.assign'), updateDeliveryProgress);
router.post('/assignments/:id/resend-otp', requireAuth, requirePasswordChanged, resendDeliveryOtp);
router.post('/assignments/:id/confirm-otp', requirePermission('delivery.execute', 'delivery.assign'), handleEvidenceUpload, confirmDeliveryWithOtp);
router.post('/assignments/:id/fail', requirePermission('delivery.execute', 'delivery.assign'), handleEvidenceUpload, recordFailedDelivery);
router.post('/assignments/:id/exception-confirm', requirePermission('delivery.exception'), handleEvidenceUpload, managerExceptionConfirmDelivery);

router.get('/disputes', requirePermission('delivery.exception', 'delivery.assign', 'support.read'), listDeliveryDisputes);
router.post('/disputes/:id/resolve', requirePermission('delivery.exception'), resolveDeliveryDispute);

export default router;
