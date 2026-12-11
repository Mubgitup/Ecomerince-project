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
import {
  deleteDeliveryConfigurationRecord,
  getCustomerDeliverySchedule,
  getDeliveryConfiguration,
  getDeliveryScheduleOverview,
  saveDeliveryBlackout,
  saveDeliveryProductRule,
  saveDeliveryTimeSlot,
  saveDeliveryZone
} from '../controllers/deliveryScheduleController.js';

const router = express.Router();

router.get('/schedule', requireAuth, getCustomerDeliverySchedule);
router.get('/schedule/overview', requirePermission('delivery.configure', 'delivery.assign'), getDeliveryScheduleOverview);
router.get('/configuration', requirePermission('delivery.configure'), getDeliveryConfiguration);
router.post('/configuration/zones', requirePermission('delivery.configure'), saveDeliveryZone);
router.put('/configuration/zones/:id', requirePermission('delivery.configure'), saveDeliveryZone);
router.post('/configuration/slots', requirePermission('delivery.configure'), saveDeliveryTimeSlot);
router.put('/configuration/slots/:id', requirePermission('delivery.configure'), saveDeliveryTimeSlot);
router.post('/configuration/rules', requirePermission('delivery.configure'), saveDeliveryProductRule);
router.put('/configuration/rules/:id', requirePermission('delivery.configure'), saveDeliveryProductRule);
router.post('/configuration/blackouts', requirePermission('delivery.configure'), saveDeliveryBlackout);
router.delete('/configuration/:type/:id', requirePermission('delivery.configure'), deleteDeliveryConfigurationRecord);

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
