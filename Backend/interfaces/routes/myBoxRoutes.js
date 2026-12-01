const express = require('express');
const router = express.Router();

const { getAllMyBoxes, getBoxCount, findBox, addBox, removeBox,
    addToBox, findInBox, deleteInBox, updateInBox, clearMyBox,
    clearMyBoxes, setAllBoxLevels}
    = require('../../boxes/boxControllers');
const { writeLimiter } = require('../../infrastructure/rateLimit/rateLimiter');

// Registered before '/:index' so "levels" is never parsed as a box index.
router.patch('/levels', writeLimiter, setAllBoxLevels)

router.route('/')
    .get(getAllMyBoxes)
    .post(addBox)
    .delete(clearMyBoxes)

router.route('/count')
    .get(getBoxCount)

router.route('/:index')
    .get(findBox)
    .post(addToBox)
    .delete(removeBox)
    .put(clearMyBox)


router.route('/:index/:pokemonName')
    .get(findInBox)
    .delete(deleteInBox)
    .patch(updateInBox)

module.exports = router; 