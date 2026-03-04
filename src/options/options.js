/**
 * GitHub Stars Manager - Options Page
 * 设置页面逻辑
 */

import { storageAPI } from '../utils/storage.js';
import { githubAPI } from '../utils/github-api.js';

// ============================================================
// DOM Elements
// ============================================================

const elements = {
  tokenInput: null,
  toggleVisibility: null,
  saveToken: null,
  validateToken: null,
  tokenStatus: null,
  statusDot: null,
  statusText: null,
  userSection: null,
  userAvatar: null,
  userName: null,
  userStats: null,
  repoCount: null,
  tagCount: null,
  lastSync: null,
  syncNow: null,
  clearData: null,
  allTagsList: null,
  newTagInput: null,
  createTag: null,
  toast: null,
  toastMessage: null
};

// ============================================================
// State
// ============================================================

let state = {
  token: '',
  isValid: false,
  repositories: [],
  allTags: []
};

// ============================================================
// Initialize
// ============================================================

async function init() {
  cacheElements();
  bindEvents();
  await loadSettings();
}

function cacheElements() {
  elements.tokenInput = document.getElementById('tokenInput');
  elements.toggleVisibility = document.getElementById('toggleVisibility');
  elements.saveToken = document.getElementById('saveToken');
  elements.validateToken = document.getElementById('validateToken');
  elements.tokenStatus = document.getElementById('tokenStatus');
  elements.statusDot = document.getElementById('statusDot');
  elements.statusText = document.getElementById('statusText');
  elements.userSection = document.getElementById('userSection');
  elements.userAvatar = document.getElementById('userAvatar');
  elements.userName = document.getElementById('userName');
  elements.userStats = document.getElementById('userStats');
  elements.repoCount = document.getElementById('repoCount');
  elements.tagCount = document.getElementById('tagCount');
  elements.lastSync = document.getElementById('lastSync');
  elements.syncNow = document.getElementById('syncNow');
  elements.clearData = document.getElementById('clearData');
  elements.allTagsList = document.getElementById('allTagsList');
  elements.newTagInput = document.getElementById('newTagInput');
  elements.createTag = document.getElementById('createTag');
  elements.toast = document.getElementById('toast');
  elements.toastMessage = document.getElementById('toastMessage');
}

function bindEvents() {
  elements.tokenInput.addEventListener('input', handleTokenInput);
  elements.toggleVisibility.addEventListener('click', toggleTokenVisibility);
  elements.saveToken.addEventListener('click', saveToken);
  elements.validateToken.addEventListener('click', validateCurrentToken);
  elements.syncNow.addEventListener('click', handleSync);
  elements.clearData.addEventListener('click', handleClearData);
  elements.createTag.addEventListener('click', createNewTag);
  elements.newTagInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') createNewTag();
  });
}

// ============================================================
// Settings Loading
// ============================================================

async function loadSettings() {
  try {
    // Load token
    state.token = await storageAPI.getGitHubToken();
    state.repositories = await storageAPI.getAllRepositories();
    state.allTags = await storageAPI.getAllTags();

    // Update UI
    if (state.token) {
      elements.tokenInput.value = state.token;
      await validateToken(state.token, true);
    } else {
      updateTokenStatus(false);
    }

    updateDataStats();
    renderTags();
  } catch (error) {
    console.error('Error loading settings:', error);
  }
}

function handleTokenInput() {
  const token = elements.tokenInput.value.trim();
  elements.saveToken.disabled = !token;
}

function toggleTokenVisibility() {
  const input = elements.tokenInput;
  const eyeOpen = elements.toggleVisibility.querySelector('.eye-open');
  const eyeClosed = elements.toggleVisibility.querySelector('.eye-closed');

  if (input.type === 'password') {
    input.type = 'text';
    eyeOpen.hidden = true;
    eyeClosed.hidden = false;
  } else {
    input.type = 'password';
    eyeOpen.hidden = false;
    eyeClosed.hidden = true;
  }
}

// ============================================================
// Token Management
// ============================================================

async function saveToken() {
  const token = elements.tokenInput.value.trim();

  if (!token) {
    showToast('请输入 GitHub Token', 'error');
    return;
  }

  // Validate token format
  if (!token.startsWith('ghp_') && !token.startsWith('github_pat_')) {
    showToast('Token 格式无效', 'error');
    return;
  }

  state.token = token;
  await chrome.storage.sync.set({ githubToken: token });

  const validation = await validateToken(token, false);

  if (validation.valid) {
    showToast('Token 已保存', 'success');
    await loadUserData();
    await handleSync();

    // 通知 popup 重新加载数据
    try {
      await chrome.runtime.sendMessage({ action: 'tokenUpdated' });
    } catch (error) {
      // Popup 可能没有打开，忽略错误
      console.debug('Popup not open or message failed:', error);
    }
  } else {
    showToast(`Token 无效: ${validation.error}`, 'error');
  }
}

async function validateCurrentToken() {
  const token = elements.tokenInput.value.trim();
  if (!token) {
    showToast('请先输入 Token', 'error');
    return;
  }
  await validateToken(token, false);
}

async function validateToken(token, silent = false) {
  try {
    const validation = await githubAPI.validateToken(token);

    if (validation.valid) {
      state.isValid = true;
      updateTokenStatus(true);
      if (!silent) {
        showToast('Token 验证成功', 'success');
      }
      await loadUserData();
    } else {
      state.isValid = false;
      updateTokenStatus(false);
      if (!silent) {
        showToast(`验证失败: ${validation.error}`, 'error');
      }
    }

    return validation;
  } catch (error) {
    state.isValid = false;
    updateTokenStatus(false);
    if (!silent) {
      showToast(`验证出错: ${error.message}`, 'error');
    }
    return { valid: false, error: error.message };
  }
}

function updateTokenStatus(valid) {
  elements.statusDot.className = 'status-dot ' + (valid ? 'valid' : 'invalid');
  elements.statusText.textContent = valid ? '已配置' : '未配置';
}

// ============================================================
// User Data
// ============================================================

async function loadUserData() {
  if (!state.token || !state.isValid) return;

  try {
    const userProfile = await githubAPI.getUserProfile(state.token);

    elements.userSection.hidden = false;
    elements.userAvatar.src = userProfile.avatar_url;
    elements.userName.textContent = userProfile.login;
    elements.userStats.textContent = `${formatCount(userProfile.public_repos)} 公开仓库`;
  } catch (error) {
    console.error('Error loading user data:', error);
  }
}

function formatCount(count) {
  if (count >= 1000000) return (count / 1000000).toFixed(1) + 'M';
  if (count >= 1000) return (count / 1000).toFixed(1) + 'K';
  return count.toString();
}

// ============================================================
// Data Management
// ============================================================

function updateDataStats() {
  elements.repoCount.textContent = state.repositories.length;
  elements.tagCount.textContent = state.allTags.length;

  // 使用 storage API 获取最后同步时间
  const lastSync = localStorage.getItem('lastSyncTime') || (state.lastSyncTime);
  if (lastSync) {
    const date = new Date(lastSync);
    elements.lastSync.textContent = formatRelativeTime(date);
  } else {
    elements.lastSync.textContent = '从未';
  }
}

async function handleSync() {
  if (!state.token || !state.isValid) {
    showToast('请先配置有效的 Token', 'error');
    return;
  }

  elements.syncNow.disabled = true;
  elements.syncNow.innerHTML = `
    <svg class="spinning" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M23 4v6h-6M1 20v-6h6"/>
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
    </svg>
    同步中...
  `;

  try {
    const repos = await githubAPI.fetchStarredRepositories(state.token);

    // Merge with existing tags
    const repoMap = new Map();
    state.repositories.forEach(repo => repoMap.set(repo.fullName, repo));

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
    await storageAPI.saveRepositories(updatedRepos);
    await chrome.storage.sync.set({
      allTags: Array.from(allTags)
    });
    await storageAPI.setLastSync(new Date().toISOString());

    localStorage.setItem('lastSyncTime', new Date().toISOString());

    state.repositories = updatedRepos;
    state.allTags = Array.from(allTags);

    updateDataStats();
    renderTags();

    showToast(`成功同步 ${repos.length} 个仓库`, 'success');
  } catch (error) {
    console.error('Sync error:', error);
    showToast(`同步失败: ${error.message}`, 'error');
  } finally {
    elements.syncNow.disabled = false;
    elements.syncNow.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M23 4v6h-6M1 20v-6h6"/>
        <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
      </svg>
      立即同步
    `;
  }
}

async function handleClearData() {
  if (!confirm('确定要清除所有数据吗？这将删除所有仓库和标签信息。')) {
    return;
  }

  try {
    await storageAPI.clearAll();
    localStorage.clear();

    state.repositories = [];
    state.allTags = [];
    state.token = '';
    state.isValid = false;

    elements.tokenInput.value = '';
    elements.userSection.hidden = true;
    updateTokenStatus(false);
    updateDataStats();
    renderTags();

    showToast('数据已清除', 'success');
  } catch (error) {
    console.error('Clear error:', error);
    showToast('清除数据失败', 'error');
  }
}

// ============================================================
// Tags Management
// ============================================================

function renderTags() {
  if (state.allTags.length === 0) {
    elements.allTagsList.innerHTML = '<div class="empty-tags">暂无标签</div>';
    return;
  }

  elements.allTagsList.innerHTML = state.allTags.map(tag => {
    const count = state.repositories.filter(r => (r.tags || []).includes(tag)).length;
    return `
      <div class="tag-item" data-tag="${escapeHtml(tag)}">
        ${escapeHtml(tag)}
        <span class="tag-count-badge">(${count})</span>
        <svg class="tag-remove" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" data-tag="${escapeHtml(tag)}">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </div>
    `;
  }).join('');

  // Bind remove events
  elements.allTagsList.querySelectorAll('.tag-remove').forEach(btn => {
    btn.addEventListener('click', () => removeTag(btn.dataset.tag));
  });
}

async function createNewTag() {
  const tag = elements.newTagInput.value.trim();

  if (!tag) {
    showToast('请输入标签名称', 'error');
    return;
  }

  if (state.allTags.includes(tag)) {
    showToast('标签已存在', 'error');
    return;
  }

  if (!isValidTagName(tag)) {
    showToast('标签名称无效（最多 20 个字符）', 'error');
    return;
  }

  state.allTags.push(tag);
  await chrome.storage.sync.set({ allTags: state.allTags });

  elements.newTagInput.value = '';
  renderTags();
  updateDataStats();
  showToast(`标签 "${tag}" 已创建`, 'success');
}

async function removeTag(tag) {
  if (!confirm(`确定要删除标签 "${tag}" 吗？`)) {
    return;
  }

  // Remove tag from all repositories
  const updatedRepos = state.repositories.map(repo => ({
    ...repo,
    tags: (repo.tags || []).filter(t => t !== tag)
  }));

  // Save to storage
  await storageAPI.saveRepositories(updatedRepos);

  // Update allTags
  state.allTags = state.allTags.filter(t => t !== tag);
  await chrome.storage.sync.set({ allTags: state.allTags });

  // Update state
  state.repositories = updatedRepos;

  renderTags();
  updateDataStats();
  showToast(`标签 "${tag}" 已删除`, 'success');
}

function isValidTagName(tag) {
  return tag.length > 0 && tag.length <= 20;
}

// ============================================================
// UI Helpers
// ============================================================

function showToast(message, type = 'info') {
  elements.toastMessage.textContent = message;
  elements.toast.className = 'toast ' + type;
  elements.toast.hidden = false;

  setTimeout(() => {
    elements.toast.hidden = true;
  }, 3000);
}

function formatRelativeTime(date) {
  const now = new Date();
  const diff = now - date;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;

  return date.toLocaleDateString('zh-CN');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Add spinning animation style
const style = document.createElement('style');
style.textContent = `
  .spinning {
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;
document.head.appendChild(style);

// ============================================================
// Start
// ============================================================

// 顶层错误捕获
(async () => {
  try {
    await init();
  } catch (error) {
    console.error('Failed to initialize options:', error);
    showToast('初始化失败: ' + error.message, 'error');
  }
})();
