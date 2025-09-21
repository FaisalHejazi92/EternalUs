import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, log } from "./vite";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  try {
    const server = await registerRoutes(app);

    // Handle API 404s universally (before any SPA fallback in dev or prod)
    app.use("/api", (req, res) => {
      res.status(404).json({ 
        error: {
          message: "Not Found",
          status: 404,
          timestamp: new Date().toISOString()
        }
      });
    });

    // Use NODE_ENV directly for reliable environment detection
    const isDevelopment = process.env.NODE_ENV === "development";
    
    if (isDevelopment) {
      await setupVite(app, server);
    } else {
      // Production mode - serve static files with safe path detection
      // Get runtime directory safely without throwing
      const runtimeDir = (import.meta as any).dirname ?? path.dirname(fileURLToPath(import.meta.url));
      
      // Build static path candidates in order of preference
      const staticCandidates: string[] = [];
      
      // Primary: dist/public (where vite builds)
      staticCandidates.push(path.resolve(process.cwd(), "dist/public"));
      
      // Secondary: runtime directory + public (when bundled)
      if (runtimeDir) {
        staticCandidates.push(path.resolve(runtimeDir, "public"));
      }
      
      // Tertiary: legacy server/public location
      staticCandidates.push(path.resolve(process.cwd(), "server/public"));
      
      let staticRoot: string | null = null;
      
      // Check each candidate path safely
      for (const candidate of staticCandidates) {
        try {
          if (fs.existsSync(candidate) && fs.existsSync(path.join(candidate, "index.html"))) {
            staticRoot = candidate;
            log(`Using static files from: ${staticRoot}`);
            break;
          }
        } catch (pathError) {
          // Skip invalid path candidates
          continue;
        }
      }
      
      if (!staticRoot) {
        const error = `Client build not found. Searched paths:\n${staticCandidates.map(p => `  - ${p}`).join('\n')}\n\nTo fix this, run:\n  npm run build\n  npm start`;
        log(error, "error");
        process.exit(1);
      }
      
      // Set up static file serving
      app.use(express.static(staticRoot));
      
      // SPA fallback - only for non-API routes
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api")) {
          return next(); // Let error middleware handle API routes
        }
        res.sendFile("index.html", { root: staticRoot! });
      });
    }

    // Error handling middleware - placed at the end to catch all errors
    app.use((err: any, req: Request, res: Response, next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";

      // Log the error for debugging (but don't crash the server)
      const errorDetails = {
        method: req.method,
        url: req.url,
        status,
        message,
        stack: err.stack
      };
      
      if (status >= 500) {
        log(`Server Error: ${JSON.stringify(errorDetails)}`, "error");
      } else {
        log(`Client Error: ${req.method} ${req.url} - ${status} ${message}`, "warning");
      }

      // Send standardized error response or delegate to default handler
      if (!res.headersSent) {
        res.status(status).json({ 
          error: {
            message,
            status,
            timestamp: new Date().toISOString()
          }
        });
      } else {
        // Headers already sent, delegate to Express default error handler
        return next(err);
      }
      // Don't rethrow - let the server continue running
    });

    // ALWAYS serve the app on the port specified in the environment variable PORT
    // Other ports are firewalled. Default to 5000 if not specified.
    // this serves both the API and the client.
    // It is the only port that is not firewalled.
    const port = parseInt(process.env.PORT || '5000', 10);
    
    // Validate port configuration
    let finalPort = port;
    if (isNaN(port) || port < 1 || port > 65535) {
      log(`Invalid PORT environment variable: ${process.env.PORT}. Using default port 5000.`, "warning");
      finalPort = 5000;
    }
    
    server.listen({
      port: finalPort,
      host: "0.0.0.0",
      reusePort: true,
    }, () => {
      log(`serving on port ${finalPort} (NODE_ENV: ${process.env.NODE_ENV || 'undefined'})`);
      if (!isDevelopment) {
        log("Production mode: serving static files");
      } else {
        log("Development mode: using Vite dev server");
      }
    });
    
  } catch (startupError) {
    const errorMsg = startupError instanceof Error ? startupError.message : String(startupError);
    log(`Server startup failed: ${errorMsg}`, "error");
    console.error(startupError);
    process.exit(1);
  }
})();
