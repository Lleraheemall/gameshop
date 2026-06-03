const express = require('express');
const {
  getOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  deleteOrder,
} = require('../controllers/orderController');
const validateObjectId = require('../middleware/validateObjectId');

const router = express.Router();

router.route('/').get(getOrders).post(createOrder);
router
  .route('/:id')
  .get(validateObjectId(), getOrderById)
  .patch(validateObjectId(), updateOrderStatus)
  .delete(validateObjectId(), deleteOrder);

module.exports = router;
