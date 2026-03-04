/**
 * GitHub Stars Manager - Service Worker
 * 后台服务，处理扩展生命周期事件
 */

// ============================================================
// Utilities
// ============================================================

const REQUEST_TIMEOUT = 30000; // 30 秒超时

// 创建带超时的 fetch 包装器
function fetchWithTimeout(url, options = {}, timeout = REQUEST_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('请求超时，请检查网络连接'));
    }, timeout);

    fetch(url, options)
      .then(response => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch(error => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

// ============================================================
// Installation
// ============================================================

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('GitHub Stars Manager installed');
    // Open options page on first install (commented out - user can access via settings button)
    // chrome.runtime.openOptionsPage();
  } else if (details.reason === 'update') {
    console.log('GitHub Stars Manager updated to version', chrome.runtime.getManifest().version);
  }
});

// ============================================================
// Context Menu
// ============================================================

// Create context menu on startup and install
chrome.runtime.onStartup.addListener(() => {
  createContextMenus();
});

function createContextMenus() {
  // Remove existing menus first
  chrome.contextMenus.removeAll(() => {
    // Create menu for GitHub repository pages
    chrome.contextMenus.create({
      id: 'addToStarsManager',
      title: '添加到 Stars Manager',
      contexts: ['page'],
      documentUrlPatterns: ['https://github.com/*/*']
    });
  });
}

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'addToStarsManager') {
    // Extract repo info from URL
    const url = new URL(tab.url);
    const pathParts = url.pathname.split('/').filter(Boolean);

    if (pathParts.length >= 2) {
      const owner = pathParts[0];
      const repoName = pathParts[1];
      const fullName = `${owner}/${repoName}`;

      // Check if user has token
      const { githubToken } = await chrome.storage.sync.get('githubToken');

      if (!githubToken) {
        // Show notification to setup token first
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon48.png'),
          title: 'GitHub Stars Manager',
          message: '请先在设置中配置 GitHub Token',
          buttons: [{ title: '打开设置' }]
        }, (notificationId) => {
          if (notificationId) {
            chrome.notifications.onButtonClicked.addListener((id) => {
              if (id === notificationId) {
                chrome.runtime.openOptionsPage();
              }
            });
          }
        });
        return;
      }

      // Try to add the repo (if starred)
      try {
        // Check if repo is starred
        const response = await fetchWithTimeout(`https://api.github.com/user/starred/${fullName}`, {
          headers: {
            'Authorization': `Bearer ${githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'GitHub-Stars-Manager-Extension'
          }
        });

        if (response.ok) {
          // Repo is starred, add to storage
          const repoData = await response.json();
          const existingRepos = await getAllReposFromStorage();

          // Check if already exists
          if (existingRepos.some(r => r.fullName === fullName)) {
            chrome.notifications.create({
              type: 'basic',
              iconUrl: chrome.runtime.getURL('icons/icon48.png'),
              title: 'GitHub Stars Manager',
              message: `"${fullName}" 已在您的收藏列表中`
            });
            return;
          }

          // Create new repo entry
          const newRepo = {
            id: repoData.id,
            name: repoData.name,
            fullName: repoData.full_name,
            description: repoData.description || '',
            language: repoData.language || '',
            stars: repoData.stargazers_count,
            url: repoData.html_url,
            avatarUrl: repoData.owner?.avatar_url || '',
            tags: [],
            starredAt: repoData.starred_at || new Date().toISOString()
          };

          // Add to storage
          existingRepos.push(newRepo);
          await saveReposToStorage(existingRepos);

          chrome.notifications.create({
            type: 'basic',
            iconUrl: chrome.runtime.getURL('icons/icon48.png'),
            title: 'GitHub Stars Manager',
            message: `已添加 "${fullName}" 到您的收藏列表`,
            buttons: [{ title: '查看' }]
          });
        } else if (response.status === 404) {
          // Not starred
          chrome.notifications.create({
            type: 'basic',
            iconUrl: chrome.runtime.getURL('icons/icon48.png'),
            title: 'GitHub Stars Manager',
            message: `请先 Star "${fullName}" 后再添加到管理器`
          });
        }
      } catch (error) {
        console.error('Error adding repo:', error);
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon48.png'),
          title: 'GitHub Stars Manager',
          message: '添加仓库时出错，请稍后重试'
        });
      }
    }
  }
});

// ============================================================
// Alarm for periodic sync (Optional)
// ============================================================

// Set up alarm for daily sync check
chrome.alarms.create('dailySyncCheck', {
  periodInMinutes: 24 * 60 // 24 hours
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'dailySyncCheck') {
    // Check if we should sync
    const { lastSync } = await chrome.storage.sync.get('lastSync');
    const { githubToken } = await chrome.storage.sync.get('githubToken');

    if (!githubToken) return;

    const now = new Date();
    const lastSyncDate = lastSync ? new Date(lastSync) : null;
    const hoursSinceSync = lastSyncDate ? (now - lastSyncDate) / (1000 * 60 * 60) : Infinity;

    // Auto-sync if it's been more than 24 hours
    if (hoursSinceSync >= 24) {
      // Perform background sync
      // Note: This requires the token to be valid
      console.log('Performing background sync...');
    }
  }
});

// ============================================================
// Message Handling
// ============================================================

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'syncRepositories':
      syncRepositories(sendResponse);
      return true; // Keep message channel open for async response

    case 'getData':
      getData(sendResponse);
      return true;

    default:
      sendResponse({ error: 'Unknown action' });
  }
});

async function syncRepositories(sendResponse) {
  try {
    const { githubToken } = await chrome.storage.sync.get('githubToken');

    if (!githubToken) {
      sendResponse({ error: 'No token configured' });
      return;
    }

    // Fetch starred repos
    const repos = await fetchAllStarred(githubToken);

    // Get existing repos from local storage
    const existingRepos = await getAllReposFromStorage();
    const repoMap = new Map(existingRepos.map(r => [r.fullName, r]));

    // Merge with existing tags
    repos.forEach(repo => {
      const existing = repoMap.get(repo.fullName);
      if (existing) {
        repo.tags = existing.tags || [];
      }
      repoMap.set(repo.fullName, repo);
    });

    const updatedRepos = Array.from(repoMap.values());

    // Collect all tags
    const allTags = new Set();
    updatedRepos.forEach(repo => {
      (repo.tags || []).forEach(tag => allTags.add(tag));
    });

    // Save to storage (local for repos, sync for metadata)
    await saveReposToStorage(updatedRepos);
    await chrome.storage.sync.set({
      allTags: Array.from(allTags),
      lastSync: new Date().toISOString()
    });

    sendResponse({ success: true, count: repos.length });
  } catch (error) {
    console.error('Sync error:', error);
    sendResponse({ error: error.message });
  }
}

async function getData(sendResponse) {
  try {
    const repositories = await getAllReposFromStorage();
    const syncData = await chrome.storage.sync.get(['allTags', 'lastSync']);

    sendResponse({
      repositories,
      allTags: syncData.allTags || [],
      lastSync: syncData.lastSync
    });
  } catch (error) {
    sendResponse({ error: error.message });
  }
}

// ============================================================
// Storage Helpers (分块存储到 local storage)
// ============================================================

async function getAllReposFromStorage() {
  const meta = await chrome.storage.local.get('repos_meta');
  if (!meta.repos_meta || meta.repos_meta.totalChunks === 0) {
    return [];
  }

  const chunks = [];
  for (let i = 0; i < meta.repos_meta.totalChunks; i++) {
    const chunk = await chrome.storage.local.get(`repos_chunk_${i}`);
    if (chunk[`repos_chunk_${i}`]) {
      chunks.push(chunk[`repos_chunk_${i}`]);
    }
  }

  // 合并所有块
  const allRepos = {};
  chunks.forEach(chunk => {
    Object.assign(allRepos, chunk);
  });

  return Object.values(allRepos);
}

async function saveReposToStorage(repositories) {
  // 将数组转换为按 full name 索引的对象
  const repoMap = {};
  repositories.forEach(repo => {
    repoMap[repo.fullName] = repo;
  });

  // 分块存储以避免单个项目过大（每块约 100 个仓库）
  const repoEntries = Object.entries(repoMap);
  const chunkSize = 100;
  const chunks = [];

  for (let i = 0; i < repoEntries.length; i += chunkSize) {
    const chunk = repoEntries.slice(i, i + chunkSize);
    chunks.push(Object.fromEntries(chunk));
  }

  // 清除旧数据
  const oldKeys = await getRepoChunkKeys();
  if (oldKeys.length > 0) {
    await chrome.storage.local.remove(oldKeys);
  }

  // 存储新数据
  const setData = {};
  chunks.forEach((chunk, index) => {
    setData[`repos_chunk_${index}`] = chunk;
  });
  setData[`repos_meta`] = {
    version: 1,
    totalChunks: chunks.length,
    totalCount: repositories.length,
    lastUpdated: new Date().toISOString()
  };

  await chrome.storage.local.set(setData);
}

async function getRepoChunkKeys() {
  const allData = await chrome.storage.local.get(null);
  return Object.keys(allData).filter(key => key.startsWith('repos_chunk_'));
}

// Helper function to fetch all starred repos
async function fetchAllStarred(token) {
  const repos = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const response = await fetchWithTimeout(
      `https://api.github.com/user/starred?page=${page}&per_page=100`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'GitHub-Stars-Manager-Extension'
        }
      }
    );

    if (!response.ok) {
      throw new Error(`GitHub API error: ${response.status}`);
    }

    const data = await response.json();

    if (Array.isArray(data) && data.length > 0) {
      repos.push(...data.map(transformRepo));
      page++;
      hasMore = data.length === 100;
    } else {
      hasMore = false;
    }
  }

  return repos;
}

function transformRepo(apiData) {
  return {
    id: apiData.id,
    name: apiData.name,
    fullName: apiData.full_name,
    description: apiData.description || '',
    language: apiData.language || '',
    stars: apiData.stargazers_count,
    url: apiData.html_url,
    avatarUrl: apiData.owner?.avatar_url || '',
    tags: [],
    starredAt: apiData.starred_at || new Date().toISOString()
  };
}
