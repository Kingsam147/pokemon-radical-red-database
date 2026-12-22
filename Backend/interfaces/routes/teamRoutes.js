const express = require('express'); 
const router = express.Router(); 
const { getTeam, getAllTeams, addTeam, removeTeam, removeAllTeams, saveFullTeam } = require('../../teams/teamControllers')
const { getTeamSnapshot, saveTeamSnapshot } = require('../../teams/teamSnapshotControllers')
const { writeLimiter } = require('../../infrastructure/rateLimit/rateLimiter')

// Snapshot writes parse their own body with a 1 MB cap; jsonBodyParser skips them.
router.route('/:player/:teamName/snapshot')
    .get(getTeamSnapshot)
    .put(writeLimiter, express.json({ limit: '1mb' }), saveTeamSnapshot)

router.route('/:player/:teamName')
    .get(getTeam)
    .put(saveFullTeam)
    .delete(removeTeam)

router.route('/:player')
    .get(getAllTeams)
    .post(addTeam)
    .delete(removeAllTeams)


module.exports = router;