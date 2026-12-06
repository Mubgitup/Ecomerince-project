import crypto from 'crypto';
import { sequelize, Cart, CartItem, Product } from '../models/index.js';

export async function getOrCreateCart(req, { createIfMissing = true } = {}) {
  if (req.user) {
    if (createIfMissing) {
      const [cart] = await Cart.findOrCreate({
        where: { userId: req.user.id },
        defaults: { userId: req.user.id }
      });
      return cart;
    }
    return Cart.findOne({ where: { userId: req.user.id } });
  }

  let guestId = req.session?.guestCartId;
  if (!guestId) {
    if (!createIfMissing || !req.session) {
      return null;
    }
    guestId = crypto.randomUUID();
    req.session.guestCartId = guestId;
  }

  if (createIfMissing) {
    const [cart] = await Cart.findOrCreate({
      where: { guestId },
      defaults: { guestId }
    });
    return cart;
  }
  return Cart.findOne({ where: { guestId } });
}

export async function mergeGuestCartToUser(guestId, userId) {
  if (!guestId || !userId) return;

  await sequelize.transaction(async (transaction) => {
    const guestCart = await Cart.findOne({ where: { guestId }, transaction });
    if (!guestCart) return;

    const guestItems = await CartItem.findAll({
      where: { cartId: guestCart.id },
      transaction
    });

    if (guestItems.length > 0) {
      const [userCart] = await Cart.findOrCreate({
        where: { userId },
        defaults: { userId },
        transaction
      });

      for (const gItem of guestItems) {
        const product = await Product.findByPk(gItem.productId, { transaction });
        if (!product || !product.isActive || product.stockQuantity <= 0) {
          continue;
        }

        const existing = await CartItem.findOne({
          where: { cartId: userCart.id, productId: gItem.productId },
          transaction
        });

        const maxAllowed = Math.min(product.stockQuantity, 99);
        if (existing) {
          existing.quantity = Math.min(existing.quantity + gItem.quantity, maxAllowed);
          await existing.save({ transaction });
        } else {
          await CartItem.create({
            cartId: userCart.id,
            productId: gItem.productId,
            quantity: Math.min(gItem.quantity, maxAllowed),
            deliveryOptionId: gItem.deliveryOptionId || '1'
          }, { transaction });
        }
      }
    }

    await guestCart.destroy({ transaction });
  });
}
