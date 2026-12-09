import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { uploadWebsiteImage, validateUploadedImage } from '../middleware/upload.js';
import {
  getPublishedWebsiteContent,
  getWebsiteEditorData,
  getWebsitePreview,
  listWebsitePublications,
  publishWebsiteContent,
  restoreWebsitePublication,
  saveWebsiteDraft,
  websiteImageUploaded
} from '../controllers/websiteContentController.js';

const router = express.Router();

function handleWebsiteImageUpload(req, res, next) {
  uploadWebsiteImage.single('imageFile')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Invalid image upload.' });
    return validateUploadedImage(req, res, next);
  });
}

router.get('/published', getPublishedWebsiteContent);
router.get('/admin', requirePermission('website.view', 'website.content.edit', 'website.publish'), getWebsiteEditorData);
router.get('/preview', requirePermission('website.content.edit', 'website.branding.edit', 'website.navigation.edit'), getWebsitePreview);
router.put('/draft', requirePermission('website.content.edit', 'website.branding.edit', 'website.navigation.edit'), saveWebsiteDraft);
router.post('/publish', requirePermission('website.publish'), publishWebsiteContent);
router.get('/history', requirePermission('website.history.view'), listWebsitePublications);
router.post(
  '/history/:id/restore',
  requirePermission('website.history.view'),
  requirePermission('website.publish'),
  restoreWebsitePublication
);
router.post(
  '/upload',
  requirePermission('website.branding.edit', 'website.content.edit'),
  handleWebsiteImageUpload,
  websiteImageUploaded
);

export default router;
