const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ── personal details ──────────────────────────────────────────
const USER_ID = "vanshika_04072005";          
const EMAIL_ID = "vt5648@srmist.edu.in";    
const COLLEGE_ROLL = "RA2311026010378";        
// ──────────────────────────────────────────────────────────────────

function isValidEntry(raw) {
  const s = raw.trim();
  // X->Y  where X and Y are each exactly one uppercase letter
  return /^[A-Z]->[A-Z]$/.test(s);
}

function processData(data) {
  const invalid_entries = [];
  const duplicate_edges = [];
  const seenEdges = new Set();
  const validEdges = []; // {parent, child}

  for (const raw of data) {
    const s = typeof raw === "string" ? raw.trim() : String(raw).trim();

    if (!isValidEntry(s)) {
      invalid_entries.push(raw);
      continue;
    }

    // self-loop
    const [parent, child] = s.split("->");
    if (parent === child) {
      invalid_entries.push(raw);
      continue;
    }

    if (seenEdges.has(s)) {
      if (!duplicate_edges.includes(s)) duplicate_edges.push(s);
    } else {
      seenEdges.add(s);
      validEdges.push({ parent, child });
    }
  }

  // Build adjacency and track parentage
  // diamond rule: first-encountered parent wins
  const parentOf = {}; // child -> parent (first seen)
  const children = {}; // node -> [children]
  const allNodes = new Set();

  for (const { parent, child } of validEdges) {
    allNodes.add(parent);
    allNodes.add(child);
    if (!children[parent]) children[parent] = [];

    if (parentOf[child] === undefined) {
      parentOf[child] = parent;
      children[parent].push(child);
    }
    // silently discard subsequent parent edges for same child
  }

  // Group nodes into connected components (undirected)
  const visited = new Set();
  const components = [];

  function dfsCollect(node, comp) {
    if (visited.has(node)) return;
    visited.add(node);
    comp.add(node);
    // neighbours in valid edges (undirected)
    for (const { parent, child } of validEdges) {
      if (parent === node && !visited.has(child)) dfsCollect(child, comp);
      if (child === node && !visited.has(parent)) dfsCollect(parent, comp);
    }
  }

  for (const node of allNodes) {
    if (!visited.has(node)) {
      const comp = new Set();
      dfsCollect(node, comp);
      components.push(comp);
    }
  }

  // For each component find root(s) and detect cycles
  function hasCycleInComponent(compNodes) {
    // DFS with recursion stack using directed edges
    const state = {}; // 0=unvisited 1=in-stack 2=done
    for (const n of compNodes) state[n] = 0;

    function dfs(node) {
      state[node] = 1;
      for (const c of (children[node] || [])) {
        if (!compNodes.has(c)) continue;
        if (state[c] === 1) return true;
        if (state[c] === 0 && dfs(c)) return true;
      }
      state[node] = 2;
      return false;
    }

    for (const n of compNodes) {
      if (state[n] === 0 && dfs(n)) return true;
    }
    return false;
  }

  function buildTree(node) {
    const obj = {};
    for (const c of (children[node] || [])) {
      obj[c] = buildTree(c);
    }
    return obj;
  }

  function calcDepth(node) {
    const kids = children[node] || [];
    if (kids.length === 0) return 1;
    return 1 + Math.max(...kids.map(calcDepth));
  }

  const hierarchies = [];

  for (const comp of components) {
    const cyclic = hasCycleInComponent(comp);

    // roots = nodes not appearing as a child within this component
    const roots = [...comp].filter((n) => parentOf[n] === undefined);

    if (roots.length === 0 && cyclic) {
      // pure cycle: use lex smallest as root
      const root = [...comp].sort()[0];
      hierarchies.push({ root, tree: {}, has_cycle: true });
      continue;
    }

    if (cyclic) {
      const root = roots.sort()[0];
      hierarchies.push({ root, tree: {}, has_cycle: true });
      continue;
    }

    // non-cyclic: may have multiple roots in same component (forest within component)
    for (const root of roots.sort()) {
      const tree = { [root]: buildTree(root) };
      const depth = calcDepth(root);
      hierarchies.push({ root, tree, depth });
    }
  }

  // Sort hierarchies: non-cyclic first? No — keep order of first appearance
  // Summary
  const nonCyclic = hierarchies.filter((h) => !h.has_cycle);
  const cyclesArr = hierarchies.filter((h) => h.has_cycle);

  let largest_tree_root = "";
  if (nonCyclic.length > 0) {
    const sorted = [...nonCyclic].sort((a, b) => {
      if (b.depth !== a.depth) return b.depth - a.depth;
      return a.root.localeCompare(b.root);
    });
    largest_tree_root = sorted[0].root;
  }

  const summary = {
    total_trees: nonCyclic.length,
    total_cycles: cyclesArr.length,
    largest_tree_root,
  };

  return { invalid_entries, duplicate_edges, hierarchies, summary };
}

app.post("/bfhl", (req, res) => {
  try {
    const { data } = req.body;
    if (!Array.isArray(data)) {
      return res.status(400).json({ error: "data must be an array" });
    }

    const result = processData(data);

    return res.json({
      user_id: USER_ID,
      email_id: EMAIL_ID,
      college_roll_number: COLLEGE_ROLL,
      hierarchies: result.hierarchies,
      invalid_entries: result.invalid_entries,
      duplicate_edges: result.duplicate_edges,
      summary: result.summary,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/", (req, res) => res.send("BFHL API is running"));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));