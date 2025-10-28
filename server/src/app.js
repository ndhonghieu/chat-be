import express from "express";
import cors from "cors";
import { router } from "./routes/web.js";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api", router);

app.get("/", (req, res) => {
  res.send("Welcome to the API");
});

export default app;