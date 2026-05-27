import { Router, type IRouter } from "express";
import healthRouter from "./health";
import notebooksRouter from "./notebooks";
import sourcesRouter from "./sources";
import openaiRouter from "./openai";
import authRouter from "./auth";
import adminRouter from "./admin";
import uploadRouter from "./upload";
import studioRouter from "./studio";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(adminRouter);
router.use(notebooksRouter);
router.use(sourcesRouter);
router.use(uploadRouter);
router.use(openaiRouter);
router.use(studioRouter);

export default router;
