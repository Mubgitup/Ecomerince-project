import { sequelize, User, WebsiteContentState, WebsitePublication } from '../models/index.js';
import { recordActivity } from '../services/auditService.js';
import {
  DEFAULT_WEBSITE_CONTENT,
  changedWebsiteSections,
  cloneWebsiteContent,
  validateWebsiteContent
} from '../services/websiteContentService.js';

function hasPermission(req, permission) {
  return req.userRole === 'super_admin' || (req.userPermissions || []).includes(permission);
}

export async function getPublishedWebsiteContent(req, res, next) {
  try {
    const state = await WebsiteContentState.findByPk('main', { attributes: ['publishedContent', 'version', 'publishedAt'] });
    return res.json({ content: state?.publishedContent || DEFAULT_WEBSITE_CONTENT, version: state?.version || 0, publishedAt: state?.publishedAt || null });
  } catch (err) {
    return next(err);
  }
}

export async function getWebsiteEditorData(req, res, next) {
  try {
    const state = await WebsiteContentState.findByPk('main');
    if (!state) return res.json({ draft: DEFAULT_WEBSITE_CONTENT, published: DEFAULT_WEBSITE_CONTENT, version: 0, publishedAt: null });
    return res.json({
      draft: hasPermission(req, 'website.content.edit') ? state.draftContent : null,
      published: state.publishedContent,
      version: state.version,
      publishedAt: state.publishedAt,
      canEditBranding: hasPermission(req, 'website.branding.edit'),
      canEditNavigation: hasPermission(req, 'website.navigation.edit'),
      canEditContent: hasPermission(req, 'website.content.edit'),
      canPublish: hasPermission(req, 'website.publish'),
      canViewHistory: hasPermission(req, 'website.history.view')
    });
  } catch (err) {
    return next(err);
  }
}

export async function getWebsitePreview(req, res, next) {
  try {
    const state = await WebsiteContentState.findByPk('main', { attributes: ['draftContent'] });
    return res.json({ content: validateWebsiteContent(state?.draftContent || DEFAULT_WEBSITE_CONTENT) });
  } catch (err) {
    return next(err);
  }
}

export async function saveWebsiteDraft(req, res, next) {
  try {
    const normalized = validateWebsiteContent(req.body?.content);
    const state = await sequelize.transaction(async (transaction) => {
      const current = await WebsiteContentState.findByPk('main', { transaction, lock: transaction.LOCK.UPDATE });
      if (!current) throw Object.assign(new Error('Website content is not initialized.'), { statusCode: 503 });

      const changedSections = changedWebsiteSections(current.draftContent, normalized);
      const allowed = {
        brand: 'website.branding.edit',
        appearance: 'website.branding.edit',
        navigation: 'website.navigation.edit',
        homepage: 'website.content.edit',
        pages: 'website.content.edit',
        footer: 'website.content.edit'
      };
      const forbidden = changedSections.find((section) => !hasPermission(req, allowed[section]));
      if (forbidden) throw Object.assign(new Error(`You do not have permission to edit the ${forbidden} section.`), { statusCode: 403 });

      current.draftContent = normalized;
      current.draftUpdatedBy = req.user.id;
      await current.save({ transaction });
      return { content: cloneWebsiteContent(current.draftContent), changedSections };
    });

    await recordActivity({
      user: req.user,
      action: 'WEBSITE_DRAFT_SAVED',
      entityType: 'WebsiteContent',
      entityId: 'main',
      newValues: { changedSections: state.changedSections },
      ipAddress: req.ip
    });
    return res.json({ draft: state.content, message: 'Website draft saved.' });
  } catch (err) {
    if (!err.statusCode && err.message?.includes('must')) err.statusCode = 400;
    return next(err);
  }
}

export async function publishWebsiteContent(req, res, next) {
  try {
    const publication = await sequelize.transaction(async (transaction) => {
      const state = await WebsiteContentState.findByPk('main', { transaction, lock: transaction.LOCK.UPDATE });
      if (!state) throw Object.assign(new Error('Website content is not initialized.'), { statusCode: 503 });
      const content = validateWebsiteContent(state.draftContent);
      const version = Number(state.version || 0) + 1;
      const publishedAt = new Date();
      const entry = await WebsitePublication.create({
        version,
        contentSnapshot: content,
        publishedBy: req.user.id,
        publishedAt
      }, { transaction });
      state.publishedContent = content;
      state.version = version;
      state.publishedBy = req.user.id;
      state.publishedAt = publishedAt;
      await state.save({ transaction });
      return entry;
    });

    await recordActivity({
      user: req.user,
      action: 'WEBSITE_CONTENT_PUBLISHED',
      entityType: 'WebsitePublication',
      entityId: publication.id,
      newValues: { version: publication.version },
      ipAddress: req.ip
    });
    return res.json({ message: `Website version ${publication.version} published.`, version: publication.version, publishedAt: publication.publishedAt });
  } catch (err) {
    if (!err.statusCode && err.message?.includes('must')) err.statusCode = 400;
    return next(err);
  }
}

export async function listWebsitePublications(req, res, next) {
  try {
    const rows = await WebsitePublication.findAll({
      include: [{ model: User, as: 'publisher', attributes: ['id', 'fullName', 'email'] }],
      order: [['version', 'DESC']],
      limit: 50
    });
    return res.json({
      publications: rows.map((row) => ({
        id: row.id,
        version: row.version,
        publishedAt: row.publishedAt,
        restoredFromVersion: row.restoredFromVersion,
        publisher: row.publisher ? { id: row.publisher.id, fullName: row.publisher.fullName, email: row.publisher.email } : null
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function restoreWebsitePublication(req, res, next) {
  try {
    const source = await WebsitePublication.findByPk(req.params.id);
    if (!source) return res.status(404).json({ error: 'Published version not found.' });
    const content = validateWebsiteContent(source.contentSnapshot);
    const publication = await sequelize.transaction(async (transaction) => {
      const state = await WebsiteContentState.findByPk('main', { transaction, lock: transaction.LOCK.UPDATE });
      if (!state) throw Object.assign(new Error('Website content is not initialized.'), { statusCode: 503 });
      const version = Number(state.version || 0) + 1;
      const publishedAt = new Date();
      const entry = await WebsitePublication.create({
        version,
        contentSnapshot: content,
        publishedBy: req.user.id,
        publishedAt,
        restoredFromVersion: source.version
      }, { transaction });
      state.draftContent = content;
      state.draftUpdatedBy = req.user.id;
      state.publishedContent = content;
      state.version = version;
      state.publishedBy = req.user.id;
      state.publishedAt = publishedAt;
      await state.save({ transaction });
      return entry;
    });

    await recordActivity({
      user: req.user,
      action: 'WEBSITE_PUBLICATION_RESTORED',
      entityType: 'WebsitePublication',
      entityId: publication.id,
      newValues: { version: publication.version, restoredFromVersion: source.version },
      reason: `Restored published version ${source.version}`,
      ipAddress: req.ip
    });
    return res.json({ message: `Version ${source.version} restored as version ${publication.version}.`, version: publication.version });
  } catch (err) {
    if (!err.statusCode && err.message?.includes('must')) err.statusCode = 400;
    return next(err);
  }
}

export function websiteImageUploaded(req, res) {
  if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WEBP image to upload.' });
  return res.status(201).json({ imageUrl: `/images/website/${req.file.filename}` });
}
