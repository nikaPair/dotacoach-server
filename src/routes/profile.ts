import express from "express";
import {
    getProfile,
    getPlayerStats,
    getHeroes,
} from "../controllers/newProfileController";

const router = express.Router();

// Define /heroes before /:steamId to avoid route conflicts
router.get("/heroes", getHeroes);
router.get("/:steamId", getProfile);
router.get("/stats/:steamId", getPlayerStats);

export default router;
