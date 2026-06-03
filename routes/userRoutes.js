const express = require('express');
const {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
} = require('../controllers/userController');
const validateObjectId = require('../middleware/validateObjectId');

const router = express.Router();

router.route('/').get(getUsers).post(createUser);
router
  .route('/:id')
  .get(validateObjectId(), getUserById)
  .put(validateObjectId(), updateUser)
  .delete(validateObjectId(), deleteUser);

module.exports = router;
