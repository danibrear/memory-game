import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/landing.tsx"),
  route("/memory", "routes/memory.tsx"),
  route("/color", "routes/color.tsx"),
  route("/match", "routes/match.tsx"),
  route("/hole", "routes/hole.tsx"),
  route("/ballsort", "routes/ballsort.tsx"),
  route("/bubblepop", "routes/bubblepop.tsx"),
  route("/quadra", "routes/quadra.tsx"),
  route("/towerdefense", "routes/towerdefense.tsx"),
  route("/e", "routes/el.tsx"),
  route("/arrows", "routes/arrows.tsx"),
  route("/munch", "routes/munch.tsx"),
  route("/eggs", "routes/eggs.tsx"),
  route("/playground", "routes/playground.tsx"),
  route("/catnap", "routes/catnap.tsx"),
  route("/install", "routes/install.tsx"),
] satisfies RouteConfig;
