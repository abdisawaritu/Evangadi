import express from "express";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./question/routes/question.routes.js";

import answerRoutes from "./answer/routes/answer.routes.js";
import ragRoutes from "./rag/routes/rag.routes.js";
import adminRoutes from "./admin/routes/admin.routes.js";

import docRoutes from "./docs/routes/doc.routes.js"


export const mainRouter = express.Router();

//  Documentation for API Routes 

mainRouter.use('/docs' , docRoutes)

// Authentication routes    //  /api/auth
mainRouter.use("/auth", authRoutes);

//  /api/questions

mainRouter.use("/questions", questionRoutes);

// /api/answer
mainRouter.use("/answers", answerRoutes);

mainRouter.use("/rag", ragRoutes);

// /api/admin (administrators only)
mainRouter.use("/admin", adminRoutes);
