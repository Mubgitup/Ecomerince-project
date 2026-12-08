import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../images/products');
const evidenceDir = path.resolve(__dirname, '../images/delivery-evidence');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(evidenceDir)) {
  fs.mkdirSync(evidenceDir, { recursive: true });
}

const ALLOWED_MIME = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp']
]);

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function createImageUploader(targetDir, prefix, maxBytes) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const extFromMime = ALLOWED_MIME.get(file.mimetype) || '.jpg';
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXT.has(rawExt) ? rawExt : extFromMime;
      cb(null, `${prefix}-${Date.now()}-${crypto.randomUUID()}${safeExt}`);
    }
  });

  return multer({
    storage,
    limits: { fileSize: maxBytes },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
        return cb(new Error('Only JPG, PNG, and WEBP image files are allowed.'));
      }
      return cb(null, true);
    }
  });
}

export const uploadProductImage = createImageUploader(uploadDir, 'prod', 2 * 1024 * 1024);
export const uploadDeliveryEvidence = createImageUploader(evidenceDir, 'proof', 3 * 1024 * 1024);
