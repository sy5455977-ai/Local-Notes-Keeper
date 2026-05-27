import { Router, type IRouter } from "express";
import healthRouter from "./health";
import notebooksRouter from "./notebooks";
import sourcesRouter from "./sources";
import openaiRouter from "./openai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(notebooksRouter);
router.use(sourcesRouter);
router.use(openaiRouter);

export default router;
