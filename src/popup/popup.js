/**
 * GitHub Stars Manager - Popup Controller
 * 处理弹窗交互、数据展示和用户操作
 */

import { storageAPI } from '../utils/storage.js';
import { githubAPI } from '../utils/github-api.js';
import { createRepoCard } from '../components/repo-card.js';

// ============================================================
// State Management
// ============================================================

const state = {
  repositories: [],
  allTags: [],
  filteredRepos: [],
  activeFilters: new Set(),
  searchQuery: '',
  currentEditRepo: null,
  isLoading: false
};

// ============================================================
// DOM Elements
// ============================================================

const elements = {
  settingsBtn: null,
  searchInput: null,
  clearSearch: null,
  tagsList: null,
  clearFilters: null,
  repoList: null,
  emptyState: null,
  emptyMessage: null,
  firstSetup: null,
  loadingState: null,
  totalCount: null,
  filteredCount: null,
  refreshBtn: null,
  tagModal: null,
  closeModal: null,
  modalRepoName: null,
  modalTagsList: null,
  newTagInput: null,
  addTagBtn: null,
  suggestedTagsList: null
};

// ============================================================
// Initialize
// ============================================================

async function init() {
  try {
    cacheElements();
    bindEvents();
    await loadData();
  } catch (error) {
    console.error('Init error:', error);
    // 确保加载状态被清除
    if (elements.loadingState) {
      elements.loadingState.hidden = true;
    }
    if (elements.emptyState) {
      elements.emptyState.hidden = false;
      if (elements.emptyMessage) {
        elements.emptyMessage.textContent = '初始化失败，请重试';
      }
    }
  }
}

function cacheElements() {
  elements.settingsBtn = document.getElementById('settingsBtn');
  elements.searchInput = document.getElementById('searchInput');
  elements.clearSearch = document.getElementById('clearSearch');
  elements.tagsList = document.getElementById('tagsList');
  elements.clearFilters = document.getElementById('clearFilters');
  elements.repoList = document.getElementById('repoList');
  elements.emptyState = document.getElementById('emptyState');
  elements.emptyMessage = document.getElementById('emptyMessage');
  elements.firstSetup = document.getElementById('firstSetup');
  elements.loadingState = document.getElementById('loadingState');
  elements.totalCount = document.getElementById('totalCount');
  elements.filteredCount = document.getElementById('filteredCount');
  elements.refreshBtn = document.getElementById('refreshBtn');
  elements.tagModal = document.getElementById('tagModal');
  elements.closeModal = document.getElementById('closeModal');
  elements.modalRepoName = document.getElementById('modalRepoName');
  elements.modalTagsList = document.getElementById('modalTagsList');
  elements.newTagInput = document.getElementById('newTagInput');
  elements.addTagBtn = document.getElementById('addTagBtn');
  elements.suggestedTagsList = document.getElementById('suggestedTagsList');
}

function bindEvents() {
  // Search
  if (elements.searchInput) {
    elements.searchInput.addEventListener('input', debounce(handleSearch, 300));
  }
  if (elements.clearSearch) {
    elements.clearSearch.addEventListener('click', clearSearch);
  }

  // Filters
  if (elements.clearFilters) {
    elements.clearFilters.addEventListener('click', clearFilters);
  }

  // Refresh
  if (elements.refreshBtn) {
    elements.refreshBtn.addEventListener('click', handleRefresh);
  }

  // Settings
  if (elements.settingsBtn) {
    elements.settingsBtn.addEventListener('click', openSettings);
  }

  // First setup
  if (elements.firstSetup) {
    elements.firstSetup.addEventListener('click', openSettings);
  }

  // Modal close button
  if (elements.closeModal) {
    elements.closeModal.addEventListener('click', closeTagModal);
  }

  // Modal backdrop click to close
  if (elements.tagModal) {
    const backdrop = elements.tagModal.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', closeTagModal);
    }
  }

  // Add tag button and input
  if (elements.addTagBtn) {
    elements.addTagBtn.addEventListener('click', addNewTag);
  }
  if (elements.newTagInput) {
    elements.newTagInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') addNewTag();
    });
  }
}

// ============================================================
// Data Loading
// ============================================================

async function loadData() {
  setLoading(true);

  try {
    // Check if token exists
    const githubToken = await storageAPI.getGitHubToken();

    if (!githubToken) {
      showEmptyState('请先配置 GitHub Token');
      setLoading(false);
      return;
    }

    // Load repositories from storage (local storage for large data)
    state.repositories = await storageAPI.getAllRepositories();
    state.allTags = await storageAPI.getAllTags();

    // Get last sync time
    const lastSyncTime = await storageAPI.getLastSync();

    // Check if we need to sync (no data or old data)
    const lastSync = lastSyncTime ? new Date(lastSyncTime) : null;
    const now = new Date();
    const hoursSinceSync = lastSync ? (now - lastSync) / (1000 * 60 * 60) : Infinity;

    if (state.repositories.length === 0 || hoursSinceSync > 24) {
      await syncRepositories(githubToken);
    }

    applyFilters();
    updateStats();
    renderTags();
  } catch (error) {
    console.error('Error loading data:', error);
    showEmptyState('加载数据失败，请重试');
  } finally {
    setLoading(false);
  }
}

async function syncRepositories(token) {
  setRefreshing(true);

  try {
    const repos = await githubAPI.fetchStarredRepositories(token);

    // Merge with existing tags
    const existingRepos = state.repositories;
    const repoMap = new Map();

    // Add existing repos with their tags
    existingRepos.forEach(repo => {
      repoMap.set(repo.fullName, repo);
    });

    // Update/add new repos
    repos.forEach(repo => {
      const existing = repoMap.get(repo.fullName);
      if (existing) {
        // Preserve existing tags
        repo.tags = existing.tags || [];
      }
      repoMap.set(repo.fullName, repo);
    });

    // Convert back to array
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

    state.repositories = updatedRepos;
    state.allTags = Array.from(allTags);
  } catch (error) {
    console.error('Sync error:', error);
    throw error;
  } finally {
    setRefreshing(false);
  }
}

// ============================================================
// Filtering & Search
// ============================================================

function handleSearch(e) {
  state.searchQuery = e.target.value.toLowerCase().trim();
  if (elements.clearSearch) {
    elements.clearSearch.hidden = !state.searchQuery;
  }
  applyFilters();
}

function clearSearch() {
  state.searchQuery = '';
  if (elements.searchInput) {
    elements.searchInput.value = '';
  }
  if (elements.clearSearch) {
    elements.clearSearch.hidden = true;
  }
  applyFilters();
}

function toggleTagFilter(tag) {
  if (state.activeFilters.has(tag)) {
    state.activeFilters.delete(tag);
  } else {
    state.activeFilters.add(tag);
  }
  applyFilters();
  renderTags();
}

function clearFilters() {
  state.activeFilters.clear();
  applyFilters();
  renderTags();
}

function applyFilters() {
  state.filteredRepos = state.repositories.filter(repo => {
    // Tag filter
    if (state.activeFilters.size > 0) {
      const repoTags = new Set(repo.tags || []);
      const hasMatchingTag = [...state.activeFilters].some(tag => repoTags.has(tag));
      if (!hasMatchingTag) return false;
    }

    // Search filter
    if (state.searchQuery) {
      const searchFields = [
        repo.name,
        repo.description,
        repo.fullName,
        ...(repo.tags || [])
      ].join(' ').toLowerCase();

      if (!searchFields.includes(state.searchQuery)) return false;
    }

    return true;
  });

  renderRepositories();
  updateStats();
  updateClearFiltersButton();
}

function updateClearFiltersButton() {
  if (elements.clearFilters) {
    elements.clearFilters.hidden = state.activeFilters.size === 0;
  }
}

// ============================================================
// Rendering
// ============================================================

function renderRepositories() {
  const { repoList, emptyState, emptyMessage } = elements;

  if (!repoList) return;

  if (state.filteredRepos.length === 0) {
    repoList.textContent = '';
    if (emptyState) emptyState.hidden = false;
    if (emptyMessage) {
      emptyMessage.textContent = state.searchQuery || state.activeFilters.size > 0
        ? '没有找到匹配的仓库'
        : '暂无仓库数据';
    }
    return;
  }

  if (emptyState) emptyState.hidden = true;
  repoList.innerHTML = state.filteredRepos
    .map(repo => createRepoCard(repo, handleRepoAction))
    .join('');

  // Attach event listeners to the new cards
  attachCardListeners();
}

function attachCardListeners() {
  if (!elements.repoList) return;

  elements.repoList.querySelectorAll('.repo-card').forEach(card => {
    const repoFullName = card.dataset.repo;
    const repo = state.repositories.find(r => r.fullName === repoFullName);
    if (!repo) return;

    // Link clicks
    card.querySelectorAll('a[href]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: repo.url });
      });
    });

    // Tag filter clicks
    card.querySelectorAll('.repo-tag').forEach(tag => {
      tag.addEventListener('click', () => {
        state.activeFilters.add(tag.dataset.tag);
        applyFilters();
        renderTags();
      });
    });

    // Edit tags button
    card.querySelectorAll('.add-tag-btn-small').forEach(btn => {
      btn.addEventListener('click', () => openTagModal(repo));
    });
  });
}

function renderTags() {
  const { tagsList } = elements;

  if (!tagsList) return;

  if (state.allTags.length === 0) {
    tagsList.innerHTML = '';
    return;
  }

  tagsList.innerHTML = state.allTags.map(tag => {
    const count = state.repositories.filter(r => (r.tags || []).includes(tag)).length;
    const isActive = state.activeFilters.has(tag);
    return `
      <button class="tag-filter ${isActive ? 'active' : ''}" data-tag="${escapeHtml(tag)}">
        ${escapeHtml(tag)}
        <span class="tag-count">${count}</span>
      </button>
    `;
  }).join('');

  // Bind click events
  tagsList.querySelectorAll('.tag-filter').forEach(btn => {
    btn.addEventListener('click', () => toggleTagFilter(btn.dataset.tag));
  });
}

function updateStats() {
  if (elements.totalCount) {
    elements.totalCount.textContent = state.repositories.length;
  }
  if (elements.filteredCount) {
    elements.filteredCount.textContent = state.filteredRepos.length;
  }
}

// ============================================================
// Tag Modal
// ============================================================

function openTagModal(repo) {
  state.currentEditRepo = repo;
  elements.modalRepoName.textContent = repo.fullName;
  elements.newTagInput.value = '';

  renderModalTags(repo.tags || []);
  renderSuggestedTags();

  elements.tagModal.hidden = false;
  elements.newTagInput.focus();
}

function closeTagModal() {
  elements.tagModal.hidden = true;
  state.currentEditRepo = null;
}

function renderModalTags(tags) {
  elements.modalTagsList.innerHTML = tags.map(tag => `
    <span class="modal-tag">
      ${escapeHtml(tag)}
      <svg class="modal-tag-remove" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" data-tag="${escapeHtml(tag)}">
        <line x1="18" y1="6" x2="6" y2="18"/>
        <line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </span>
  `).join('');

  // Bind remove events
  elements.modalTagsList.querySelectorAll('.modal-tag-remove').forEach(btn => {
    btn.addEventListener('click', () => removeTag(btn.dataset.tag));
  });
}

function renderSuggestedTags() {
  const currentTags = new Set(state.currentEditRepo?.tags || []);
  const suggestedTags = ['前端', '后端', '工具', '框架', 'AI', 'DevOps', '学习资源', '算法'];
  const availableSuggestions = suggestedTags.filter(t => !currentTags.has(t));

  elements.suggestedTagsList.innerHTML = availableSuggestions.map(tag => `
    <button class="suggested-tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>
  `).join('');

  elements.suggestedTagsList.querySelectorAll('.suggested-tag').forEach(btn => {
    btn.addEventListener('click', () => addTag(btn.dataset.tag));
  });
}

async function addNewTag() {
  const tag = elements.newTagInput.value.trim();
  if (!tag) return;

  await addTag(tag);
  elements.newTagInput.value = '';
}

async function addTag(tag) {
  if (!state.currentEditRepo) return;

  const repo = state.currentEditRepo;
  const tags = new Set(repo.tags || []);

  if (tags.has(tag)) return;

  tags.add(tag);
  repo.tags = Array.from(tags);

  await storageAPI.saveRepository(repo);

  // Update state
  const idx = state.repositories.findIndex(r => r.fullName === repo.fullName);
  if (idx !== -1) {
    state.repositories[idx] = repo;
  }

  // Update allTags (saveRepository 已自动处理，但需要更新本地状态)
  if (!state.allTags.includes(tag)) {
    state.allTags.push(tag);
  }

  // Refresh UI
  renderModalTags(repo.tags);
  renderSuggestedTags();
  renderRepositories();
  renderTags();
}

async function removeTag(tag) {
  if (!state.currentEditRepo) return;

  const repo = state.currentEditRepo;
  repo.tags = (repo.tags || []).filter(t => t !== tag);

  await storageAPI.saveRepository(repo);

  // Update state
  const idx = state.repositories.findIndex(r => r.fullName === repo.fullName);
  if (idx !== -1) {
    state.repositories[idx] = repo;
  }

  // Check if tag is still used (saveRepository 已自动处理，但需要更新本地状态)
  const stillUsed = state.repositories.some(r => (r.tags || []).includes(tag));
  if (!stillUsed) {
    state.allTags = state.allTags.filter(t => t !== tag);
  }

  // Refresh UI
  renderModalTags(repo.tags);
  renderSuggestedTags();
  renderRepositories();
  renderTags();
}

// ============================================================
// Event Handlers
// ============================================================

function handleRepoAction(action, repo, data) {
  switch (action) {
    case 'open':
      chrome.tabs.create({ url: repo.url });
      break;
    case 'editTags':
      openTagModal(repo);
      break;
    case 'filterByTag':
      state.activeFilters.add(data);
      applyFilters();
      renderTags();
      break;
  }
}

async function handleRefresh() {
  const githubToken = await storageAPI.getGitHubToken();
  if (!githubToken) {
    openSettings();
    return;
  }

  try {
    await syncRepositories(githubToken);
    applyFilters();
    renderTags();
  } catch (error) {
    console.error('Refresh failed:', error);
    showEmptyState('同步失败，请检查网络连接');
  }
}

function openSettings() {
  chrome.runtime.openOptionsPage();
}

// ============================================================
// UI Helpers
// ============================================================

function setLoading(loading) {
  state.isLoading = loading;
  if (elements.loadingState) {
    elements.loadingState.hidden = !loading;
  }
  if (elements.repoList) {
    elements.repoList.hidden = loading;
  }
}

function setRefreshing(refreshing) {
  if (elements.refreshBtn) {
    elements.refreshBtn.classList.toggle('spinning', refreshing);
  }
}

function showEmptyState(message) {
  if (elements.emptyState) {
    elements.emptyState.hidden = false;
  }
  if (elements.emptyMessage) {
    elements.emptyMessage.textContent = message;
  }
  if (elements.repoList) {
    elements.repoList.innerHTML = '';
  }
}

function debounce(fn, delay) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), delay);
  };
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ============================================================
// Message Listener
// ============================================================

// 监听来自 options 页面的消息（如 token 更新）
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'tokenUpdated') {
    // Token 已更新，重新加载数据
    loadData();
  }
  return true;
});

// ============================================================
// Start
// ============================================================

// 顶层错误捕获 - 确保初始化失败时能正确显示错误状态
(async () => {
  try {
    await init();
  } catch (error) {
    console.error('Failed to initialize popup:', error);

    // 确保加载状态被清除
    const loadingState = document.getElementById('loadingState');
    const emptyState = document.getElementById('emptyState');
    const emptyMessage = document.getElementById('emptyMessage');

    if (loadingState) {
      loadingState.hidden = true;
    }
    if (emptyState) {
      emptyState.hidden = false;
    }
    if (emptyMessage) {
      emptyMessage.textContent = '初始化失败: ' + error.message;
    }
  }
})();
