import express from 'express';
import cron from 'node-cron';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import nunjucks from 'nunjucks';
import { build } from './build.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = process.env.PORT || 5050;
const DATA_DIR = join(__dirname, 'data');
const MANUAL_FILE = join(DATA_DIR, 'manual.json');
const SITE_DATA_FILE = join(DATA_DIR, 'site_data.json');
const FEATURED_PROJECTS_FILE = join(DATA_DIR, 'featured-projects.json');
const TEMPLATES_DIR = join(__dirname, 'templates');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Configure Nunjucks for admin templates
nunjucks.configure(TEMPLATES_DIR, {
  autoescape: true,
  express: app,
});

function loadManual() {
  try {
    if (existsSync(MANUAL_FILE)) {
      return JSON.parse(readFileSync(MANUAL_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveManual(data) {
  writeFileSync(MANUAL_FILE, JSON.stringify(data, null, 2));
}

function loadJSON(filepath) {
  try {
    if (existsSync(filepath)) {
      return JSON.parse(readFileSync(filepath, 'utf-8'));
    }
  } catch {}
  return null;
}

function getEligibleRepos() {
  const siteData = loadJSON(SITE_DATA_FILE) || {};
  const featuredProjects = loadJSON(FEATURED_PROJECTS_FILE) || [];
  const allRepos = siteData.repos || [];
  const featuredRepoNames = featuredProjects.map(p => p.repo.toLowerCase());

  return allRepos
    .filter(r => !r.fork)
    .filter(r => !featuredRepoNames.includes(r.name.toLowerCase()))
    .filter(r => r.stargazers_count >= 1)
    .sort((a, b) => b.stargazers_count - a.stargazers_count);
}

// Admin UI
app.get('/', (req, res) => {
  const manual = loadManual();
  const eligibleRepos = getEligibleRepos();
  const hiddenRepos = manual.hidden_repos || [];
  res.render('admin.njk', {
    eligible_repos: eligibleRepos,
    hidden_repos: hiddenRepos,
    message: req.query.message || null,
  });
});

// Save data
app.post('/save', (req, res) => {
  const body = req.body;

  // Hidden repos
  const hidden_repos = [].concat(body['hidden_repos'] || body['hidden_repos[]'] || []).filter(Boolean);

  saveManual({ hidden_repos });
  res.redirect('/?message=Saved successfully');
});

// Trigger manual build
let building = false;
app.post('/build', async (req, res) => {
  if (building) {
    return res.redirect('/?message=Build already in progress');
  }
  building = true;
  const gitPush = req.body.git_push === '1';
  const bypassCache = req.body.bypass_cache === '1';
  try {
    await build({ gitPush, bypassCache });
    res.redirect('/?message=Build complete' + (gitPush ? ' and pushed' : ''));
  } catch (err) {
    console.error('Build failed:', err);
    res.redirect('/?message=Build failed: ' + err.message);
  } finally {
    building = false;
  }
});

// Schedule daily build at 6am
cron.schedule('0 6 * * *', async () => {
  console.log('Running scheduled build...');
  try {
    await build({ gitPush: true });
  } catch (err) {
    console.error('Scheduled build failed:', err);
  }
});

app.listen(PORT, () => {
  console.log(`Admin server running at http://localhost:${PORT}`);
});
