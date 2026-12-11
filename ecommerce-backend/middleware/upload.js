import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../images/products');
const evidenceDir = path.resolve(__dirname, '../images/delivery-evidence');
const websiteDir = path.resolve(__dirname, '../images/website');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

if (!fs.existsSync(evidenceDir)) {
  fs.mkdirSync(evidenceDir, { recursive: true });
}

if (!fs.existsSync(websiteDir)) {
  fs.mkdirSync(websiteDir, { recursive: true });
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
      const expectedExt = ALLOWED_MIME.get(file.mimetype);
      if (ext !== expectedExt && !(expectedExt === '.jpg' && ext === '.jpeg')) {
        return cb(new Error('The image file extension must match its content type.'));
      }
      return cb(null, true);
    }
  });
}

export async function validateUploadedImage(req, res, next) {
  if (!req.file) return next();
  try {
    const data = await fs.promises.readFile(req.file.path);
    const isJpeg = req.file.mimetype === 'image/jpeg' && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
    const isPng = req.file.mimetype === 'image/png' && data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp = req.file.mimetype === 'image/webp' && data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ error: 'The uploaded file content is not a valid JPG, PNG, or WEBP image.' });
    }
    return next();
  } catch (err) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ error: 'The uploaded image could not be validated.' });
  }
}

export const uploadProductImage = createImageUploader(uploadDir, 'prod', 2 * 1024 * 1024);
export const uploadDeliveryEvidence = createImageUploader(evidenceDir, 'proof', 3 * 1024 * 1024);
export const uploadWebsiteImage = createImageUploader(websiteDir, 'site', 3 * 1024 * 1024);
