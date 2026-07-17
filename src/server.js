const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");

const { testDbConnection } = require("./config/db");
const authRoutes = require("./routes/auth.routes");
const appsRoutes = require("./routes/apps.routes");
const usersRoutes = require("./routes/users.routes");
const { authRequired, pageRoleGuard, ROLES } = require("./middlewares/auth");
const env = require("./config/env");

const app = express();

if (env.nodeEnv === "production") {
  app.set("trust proxy", 1);
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return originalJson(body);
  };
  next();
});

app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
      } else if (filePath.endsWith(".css")) {
        res.setHeader("Content-Type", "text/css; charset=utf-8");
      } else if (filePath.endsWith(".js")) {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      }
    }
  })
);

app.get("/", (req, res) => {
  return res.redirect("/login.html");
});

app.get("/panel", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "panel.html"));
});

app.get(
  "/panel/users",
  authRequired,
  pageRoleGuard(ROLES.SUPER_ADMIN),
  (_, res) => {
    return res.sendFile(path.join(__dirname, "public", "panel-users.html"));
  }
);

app.get(
  "/apps/new",
  authRequired,
  pageRoleGuard(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  (_, res) => {
    return res.sendFile(path.join(__dirname, "public", "app-new.html"));
  }
);

app.get(
  "/apps/:id/edit",
  authRequired,
  pageRoleGuard(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  (_, res) => {
    return res.sendFile(path.join(__dirname, "public", "app-edit.html"));
  }
);

app.get("/apps/:id/friendify", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-friendify.html"));
});

app.get("/apps/:id/mindcoach", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-mindcoach.html"));
});

app.get("/apps/:id/chatface", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-chatface.html"));
});

app.get("/apps/:id/slim30", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-slim30.html"));
});

app.get("/apps/:id/sixpack30", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-sixpack30.html"));
});

app.get("/apps/:id/breathpath", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-breathpath.html"));
});

app.get("/apps/:id/yogiface", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-yogiface.html"));
});

app.get("/apps/:id/lingolabuddy", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-lingolabuddy.html"));
});

app.get("/apps/:id/live-lingola", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-live-lingola.html"));
});

app.get("/apps/:id/homeworksnap", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-homeworksnap.html"));
});

app.get("/apps/:id/aulix", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-aulix.html"));
});

app.get("/apps/:id/nightflow", authRequired, (_, res) => {
  return res.sendFile(path.join(__dirname, "public", "apps-nightflow.html"));
});

app.use("/api/auth", authRoutes);
app.use("/api/apps", appsRoutes);
app.use("/api/users", usersRoutes);

app.get("/health", (_, res) => {
  return res.json({ ok: true });
});

app.use("/api", (_, res) => {
  return res.status(404).json({ message: "API endpoint bulunamadi." });
});

app.use((_, res) => {
  return res.redirect("/login.html");
});

async function start() {
  try {
    await testDbConnection();
    app.listen(env.port, env.host, () => {
      const publicUrl = env.publicUrl || `http://localhost:${env.port}`;
      console.log(`Server hazir: ${publicUrl}`);
    });
  } catch (error) {
    console.error("DB baglantisi kurulamadi:", error.message);
    process.exit(1);
  }
}

start();
