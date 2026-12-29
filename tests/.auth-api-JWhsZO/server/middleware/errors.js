import { ZodError } from "zod";
const notFound = (req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: `No route for ${req.method} ${req.path}.` } });
};
const errorHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the submitted values.",
        fields: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
      }
    });
    return;
  }
  if (error instanceof Error && error.message === "JWT_ACCESS_SECRET must be configured with at least 32 non-placeholder characters.") {
    console.error("Authentication configuration error:", error.message);
    res.status(503).json({ error: { code: "AUTH_UNAVAILABLE", message: "Authentication is temporarily unavailable." } });
    return;
  }
  console.error("Unhandled API error:", error);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." } });
};
export {
  errorHandler,
  notFound
};
