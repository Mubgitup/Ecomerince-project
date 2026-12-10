import { sequelize } from './db.js';
import { Role } from './Role.js';
import { Permission } from './Permission.js';
import { RolePermission } from './RolePermission.js';
import { User } from './User.js';
import { EmployeeProfile } from './EmployeeProfile.js';
import { PasswordResetToken } from './PasswordResetToken.js';
import { Category } from './Category.js';
import { Product } from './Product.js';
import { PriceHistory } from './PriceHistory.js';
import { PriceChangeRequest } from './PriceChangeRequest.js';
import { InventoryMovement } from './InventoryMovement.js';
import { DeliveryOption } from './DeliveryOption.js';
import { Cart } from './Cart.js';
import { CartItem } from './CartItem.js';
import { Order } from './Order.js';
import { OrderItem } from './OrderItem.js';
import { OrderStatusHistory } from './OrderStatusHistory.js';
import { Payment } from './Payment.js';
import { RefundRequest } from './RefundRequest.js';
import { DeliveryAssignment } from './DeliveryAssignment.js';
import { DeliveryOtpRecord } from './DeliveryOtpRecord.js';
import { DeliveryAttempt } from './DeliveryAttempt.js';
import { DeliveryDispute } from './DeliveryDispute.js';
import { SupportTicket } from './SupportTicket.js';
import { SupportMessage } from './SupportMessage.js';
import { Notification } from './Notification.js';
import { ActivityLog } from './ActivityLog.js';
import { ApprovalRequest } from './ApprovalRequest.js';
import { BusinessSetting } from './BusinessSetting.js';
import { WebsiteContentState } from './WebsiteContentState.js';
import { WebsitePublication } from './WebsitePublication.js';
import { Expense } from './Expense.js';
import { ProductAttribute } from './ProductAttribute.js';
import { CategoryProductAttribute } from './CategoryProductAttribute.js';
import { ProductVariant } from './ProductVariant.js';
import { CustomerAddress } from './CustomerAddress.js';
import { DeliveryZone } from './DeliveryZone.js';
import { DeliveryTimeSlot } from './DeliveryTimeSlot.js';
import { DeliveryProductRule } from './DeliveryProductRule.js';
import { DeliveryBlackoutDate } from './DeliveryBlackoutDate.js';
import { DeliveryBooking } from './DeliveryBooking.js';
import { StockNotificationSubscription } from './StockNotificationSubscription.js';
import { StockNotificationEvent } from './StockNotificationEvent.js';
import { StockNotificationDelivery } from './StockNotificationDelivery.js';

// RBAC
Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'roleId', otherKey: 'permissionId', as: 'permissions' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permissionId', otherKey: 'roleId', as: 'roles' });
Role.hasMany(User, { foreignKey: 'roleId', as: 'users', onDelete: 'SET NULL' });
User.belongsTo(Role, { foreignKey: 'roleId', as: 'roleRecord' });

User.hasOne(EmployeeProfile, { foreignKey: 'userId', as: 'employeeProfile', onDelete: 'CASCADE' });
EmployeeProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Password reset
User.hasMany(PasswordResetToken, { foreignKey: 'userId', as: 'resetTokens', onDelete: 'CASCADE' });
PasswordResetToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Store & Pricing & Inventory
Category.hasMany(Category, { foreignKey: 'parentId', as: 'subcategories', onDelete: 'SET NULL' });
Category.belongsTo(Category, { foreignKey: 'parentId', as: 'parent' });
Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products', onDelete: 'SET NULL' });
Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

Product.hasMany(PriceHistory, { foreignKey: 'productId', as: 'priceHistory', onDelete: 'CASCADE' });
PriceHistory.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
PriceHistory.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
PriceHistory.belongsTo(User, { foreignKey: 'approvedBy', as: 'approver' });

Product.hasMany(PriceChangeRequest, { foreignKey: 'productId', as: 'priceChangeRequests', onDelete: 'CASCADE' });
PriceChangeRequest.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
PriceChangeRequest.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
PriceChangeRequest.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });

Product.hasMany(InventoryMovement, { foreignKey: 'productId', as: 'inventoryMovements', onDelete: 'CASCADE' });
InventoryMovement.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
InventoryMovement.belongsTo(User, { foreignKey: 'performedBy', as: 'actor' });

// Cart
User.hasOne(Cart, { foreignKey: 'userId', as: 'cart', onDelete: 'CASCADE' });
Cart.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Cart.hasMany(CartItem, { foreignKey: 'cartId', as: 'items', onDelete: 'CASCADE' });
CartItem.belongsTo(Cart, { foreignKey: 'cartId', as: 'cart' });
Product.hasMany(CartItem, { foreignKey: 'productId', as: 'cartItems', onDelete: 'CASCADE' });
CartItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
DeliveryOption.hasMany(CartItem, { foreignKey: 'deliveryOptionId', as: 'cartItems' });
CartItem.belongsTo(DeliveryOption, { foreignKey: 'deliveryOptionId', as: 'deliveryOption' });

// Orders & Payments & Refunds
User.hasMany(Order, { foreignKey: 'userId', as: 'orders', onDelete: 'SET NULL' });
Order.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Order.hasMany(OrderItem, { foreignKey: 'orderId', as: 'items', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Product.hasMany(OrderItem, { foreignKey: 'productId', as: 'orderItems', onDelete: 'SET NULL' });
OrderItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

Order.hasMany(OrderStatusHistory, { foreignKey: 'orderId', as: 'statusHistory', onDelete: 'CASCADE' });
OrderStatusHistory.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
OrderStatusHistory.belongsTo(User, { foreignKey: 'changedBy', as: 'actor' });

Order.hasMany(Payment, { foreignKey: 'orderId', as: 'payments', onDelete: 'CASCADE' });
Payment.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Payment.belongsTo(User, { foreignKey: 'userId', as: 'customer' });
Payment.belongsTo(User, { foreignKey: 'verifiedBy', as: 'verifier' });

Order.hasMany(RefundRequest, { foreignKey: 'orderId', as: 'refundRequests', onDelete: 'CASCADE' });
RefundRequest.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
RefundRequest.belongsTo(User, { foreignKey: 'userId', as: 'customer' });
RefundRequest.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });

// Delivery
Order.hasOne(DeliveryAssignment, { foreignKey: 'orderId', as: 'deliveryAssignment', onDelete: 'CASCADE' });
DeliveryAssignment.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
DeliveryAssignment.belongsTo(User, { foreignKey: 'deliveryUserId', as: 'driver' });
DeliveryAssignment.belongsTo(User, { foreignKey: 'assignedBy', as: 'assigner' });

DeliveryAssignment.hasMany(DeliveryOtpRecord, { foreignKey: 'deliveryAssignmentId', as: 'otpRecords', onDelete: 'CASCADE' });
DeliveryOtpRecord.belongsTo(DeliveryAssignment, { foreignKey: 'deliveryAssignmentId', as: 'assignment' });

DeliveryAssignment.hasMany(DeliveryAttempt, { foreignKey: 'deliveryAssignmentId', as: 'attempts', onDelete: 'CASCADE' });
DeliveryAttempt.belongsTo(DeliveryAssignment, { foreignKey: 'deliveryAssignmentId', as: 'assignment' });

Order.hasMany(DeliveryDispute, { foreignKey: 'orderId', as: 'disputes', onDelete: 'CASCADE' });
DeliveryDispute.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
DeliveryDispute.belongsTo(User, { foreignKey: 'userId', as: 'customer' });
DeliveryDispute.belongsTo(User, { foreignKey: 'handledBy', as: 'handler' });

// Support
User.hasMany(SupportTicket, { foreignKey: 'userId', as: 'supportTickets', onDelete: 'SET NULL' });
SupportTicket.belongsTo(User, { foreignKey: 'userId', as: 'customer' });
SupportTicket.belongsTo(User, { foreignKey: 'assignedTo', as: 'assignee' });
SupportTicket.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
SupportTicket.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

SupportTicket.hasMany(SupportMessage, { foreignKey: 'ticketId', as: 'messages', onDelete: 'CASCADE' });
SupportMessage.belongsTo(SupportTicket, { foreignKey: 'ticketId', as: 'ticket' });

// Notifications, Audit Logs, Approvals
User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications', onDelete: 'CASCADE' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

ActivityLog.belongsTo(User, { foreignKey: 'userId', as: 'actor' });

ApprovalRequest.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
ApprovalRequest.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });
WebsiteContentState.belongsTo(User, { foreignKey: 'draftUpdatedBy', as: 'draftEditor' });
WebsiteContentState.belongsTo(User, { foreignKey: 'publishedBy', as: 'publisher' });
WebsitePublication.belongsTo(User, { foreignKey: 'publishedBy', as: 'publisher' });
Expense.belongsTo(User, { foreignKey: 'recordedBy', as: 'recorder' });
Expense.belongsTo(User, { foreignKey: 'approvedBy', as: 'approver' });

// Product attributes and purchasable variants
Product.hasMany(ProductVariant, { foreignKey: 'productId', as: 'variants', onDelete: 'CASCADE' });
ProductVariant.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Category.belongsToMany(ProductAttribute, { through: CategoryProductAttribute, foreignKey: 'categoryId', otherKey: 'attributeId', as: 'productAttributes' });
ProductAttribute.belongsToMany(Category, { through: CategoryProductAttribute, foreignKey: 'attributeId', otherKey: 'categoryId', as: 'categories' });
Category.hasMany(CategoryProductAttribute, { foreignKey: 'categoryId', as: 'attributeAssignments', onDelete: 'CASCADE' });
CategoryProductAttribute.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });
ProductAttribute.hasMany(CategoryProductAttribute, { foreignKey: 'attributeId', as: 'categoryAssignments', onDelete: 'CASCADE' });
CategoryProductAttribute.belongsTo(ProductAttribute, { foreignKey: 'attributeId', as: 'attribute' });
ProductVariant.hasMany(CartItem, { foreignKey: 'variantId', as: 'cartItems' });
CartItem.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });
ProductVariant.hasMany(OrderItem, { foreignKey: 'variantId', as: 'orderItems' });
OrderItem.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });
ProductVariant.hasMany(InventoryMovement, { foreignKey: 'variantId', as: 'inventoryMovements' });
InventoryMovement.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });

// Customer delivery addresses and delivery scheduling
User.hasMany(CustomerAddress, { foreignKey: 'userId', as: 'addresses', onDelete: 'CASCADE' });
CustomerAddress.belongsTo(User, { foreignKey: 'userId', as: 'user' });
DeliveryZone.hasMany(CustomerAddress, { foreignKey: 'zoneId', as: 'addresses' });
CustomerAddress.belongsTo(DeliveryZone, { foreignKey: 'zoneId', as: 'zone' });
DeliveryZone.hasMany(DeliveryBooking, { foreignKey: 'zoneId', as: 'bookings' });
DeliveryBooking.belongsTo(DeliveryZone, { foreignKey: 'zoneId', as: 'zone' });
DeliveryTimeSlot.hasMany(DeliveryBooking, { foreignKey: 'timeSlotId', as: 'bookings' });
DeliveryBooking.belongsTo(DeliveryTimeSlot, { foreignKey: 'timeSlotId', as: 'timeSlot' });
Order.hasOne(DeliveryBooking, { foreignKey: 'orderId', as: 'scheduledDelivery', onDelete: 'CASCADE' });
DeliveryBooking.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Product.hasMany(DeliveryProductRule, { foreignKey: 'productId', as: 'deliveryRules', onDelete: 'CASCADE' });
DeliveryProductRule.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Category.hasMany(DeliveryProductRule, { foreignKey: 'categoryId', as: 'deliveryRules', onDelete: 'CASCADE' });
DeliveryProductRule.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

// Back-in-stock subscriptions and delivery history
User.hasMany(StockNotificationSubscription, { foreignKey: 'userId', as: 'stockSubscriptions', onDelete: 'CASCADE' });
StockNotificationSubscription.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Product.hasMany(StockNotificationSubscription, { foreignKey: 'productId', as: 'stockSubscriptions', onDelete: 'CASCADE' });
StockNotificationSubscription.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
ProductVariant.hasMany(StockNotificationSubscription, { foreignKey: 'variantId', as: 'stockSubscriptions', onDelete: 'CASCADE' });
StockNotificationSubscription.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });
Product.hasMany(StockNotificationEvent, { foreignKey: 'productId', as: 'stockEvents', onDelete: 'CASCADE' });
StockNotificationEvent.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
ProductVariant.hasMany(StockNotificationEvent, { foreignKey: 'variantId', as: 'stockEvents', onDelete: 'CASCADE' });
StockNotificationEvent.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });
InventoryMovement.hasOne(StockNotificationEvent, { foreignKey: 'inventoryMovementId', as: 'stockNotificationEvent', onDelete: 'CASCADE' });
StockNotificationEvent.belongsTo(InventoryMovement, { foreignKey: 'inventoryMovementId', as: 'inventoryMovement' });
StockNotificationEvent.hasMany(StockNotificationDelivery, { foreignKey: 'eventId', as: 'deliveries', onDelete: 'CASCADE' });
StockNotificationDelivery.belongsTo(StockNotificationEvent, { foreignKey: 'eventId', as: 'event' });
StockNotificationSubscription.hasMany(StockNotificationDelivery, { foreignKey: 'subscriptionId', as: 'deliveryHistory', onDelete: 'CASCADE' });
StockNotificationDelivery.belongsTo(StockNotificationSubscription, { foreignKey: 'subscriptionId', as: 'subscription' });

export {
  sequelize,
  Role,
  Permission,
  RolePermission,
  User,
  EmployeeProfile,
  PasswordResetToken,
  Category,
  Product,
  PriceHistory,
  PriceChangeRequest,
  InventoryMovement,
  DeliveryOption,
  Cart,
  CartItem,
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  RefundRequest,
  DeliveryAssignment,
  DeliveryOtpRecord,
  DeliveryAttempt,
  DeliveryDispute,
  SupportTicket,
  SupportMessage,
  Notification,
  ActivityLog,
  ApprovalRequest,
  BusinessSetting,
  WebsiteContentState,
  WebsitePublication,
  Expense,
  ProductAttribute,
  CategoryProductAttribute,
  ProductVariant,
  CustomerAddress,
  DeliveryZone,
  DeliveryTimeSlot,
  DeliveryProductRule,
  DeliveryBlackoutDate,
  DeliveryBooking,
  StockNotificationSubscription,
  StockNotificationEvent,
  StockNotificationDelivery
};
