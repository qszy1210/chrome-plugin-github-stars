/**
 * Chrome Storage API Wrapper
 * 混合存储策略：
 * - chrome.storage.local: 存储大量仓库数据（约 5MB 容量）
 * - chrome.storage.sync: 存储 token、标签、最后同步时间等元数据（可跨设备同步）
 */

export const storageAPI = {
  // ============================================================
  // Repositories (使用 local storage，容量更大)
  // ============================================================

  /**
   * 保存所有仓库数据到 local storage
   */
  async saveRepositories(repositories) {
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
    const oldKeys = await this._getRepoChunkKeys();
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
  },

  /**
   * 从 local storage 获取所有仓库数据
   */
  async getAllRepositories() {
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
  },

  /**
   * 保存或更新单个仓库
   */
  async saveRepository(repo) {
    const repositories = await this.getAllRepositories();
    const repoMap = new Map(repositories.map(r => [r.fullName, r]));
    repoMap.set(repo.fullName, repo);

    await this.saveRepositories(Array.from(repoMap.values()));

    // 更新标签
    await this._updateAllTagsFromRepos(Array.from(repoMap.values()));
  },

  /**
   * 获取单个仓库
   */
  async getRepository(fullName) {
    const repositories = await this.getAllRepositories();
    return repositories.find(r => r.fullName === fullName);
  },

  /**
   * 获取所有仓库块键名
   */
  async _getRepoChunkKeys() {
    const allData = await chrome.storage.local.get(null);
    return Object.keys(allData).filter(key => key.startsWith('repos_chunk_'));
  },

  // ============================================================
  // Tags (使用 sync storage，可跨设备同步)
  // ============================================================

  /**
   * 从所有仓库中更新标签列表
   */
  async _updateAllTagsFromRepos(repositories) {
    const allTags = new Set();
    repositories.forEach(repo => {
      (repo.tags || []).forEach(tag => allTags.add(tag));
    });

    await chrome.storage.sync.set({
      allTags: Array.from(allTags)
    });
  },

  /**
   * 添加标签到仓库
   */
  async addTag(fullName, tag) {
    const repo = await this.getRepository(fullName);
    if (!repo) return null;

    const tags = new Set(repo.tags || []);
    tags.add(tag);
    repo.tags = Array.from(tags);

    await this.saveRepository(repo);

    // 更新全局标签列表
    const allTags = await this.getAllTags();
    if (!allTags.includes(tag)) {
      allTags.push(tag);
      await chrome.storage.sync.set({ allTags });
    }

    return repo;
  },

  /**
   * 从仓库移除标签
   */
  async removeTag(fullName, tag) {
    const repo = await this.getRepository(fullName);
    if (!repo) return null;

    repo.tags = (repo.tags || []).filter(t => t !== tag);
    await this.saveRepository(repo);

    // 检查标签是否还被使用
    const repositories = await this.getAllRepositories();
    const stillUsed = repositories.some(r => (r.tags || []).includes(tag));

    if (!stillUsed) {
      const allTags = await this.getAllTags();
      const updatedTags = allTags.filter(t => t !== tag);
      await chrome.storage.sync.set({ allTags: updatedTags });
    }

    return repo;
  },

  /**
   * 获取所有标签
   */
  async getAllTags() {
    const result = await chrome.storage.sync.get('allTags');
    return result.allTags || [];
  },

  // ============================================================
  // Token & Metadata (使用 sync storage)
  // ============================================================

  /**
   * 获取 GitHub token
   */
  async getGitHubToken() {
    const result = await chrome.storage.sync.get('githubToken');
    return result.githubToken;
  },

  /**
   * 设置 GitHub token
   */
  async setGitHubToken(token) {
    await chrome.storage.sync.set({ githubToken: token });
  },

  /**
   * 获取最后同步时间
   */
  async getLastSync() {
    const result = await chrome.storage.sync.get('lastSync');
    return result.lastSync;
  },

  /**
   * 设置最后同步时间
   */
  async setLastSync(time) {
    await chrome.storage.sync.set({ lastSync: time });
  },

  // ============================================================
  // Utility Methods
  // ============================================================

  /**
   * 清除所有数据
   */
  async clearAll() {
    await chrome.storage.local.clear();
    await chrome.storage.sync.clear();
  },

  /**
   * 获取存储使用情况统计
   */
  async getStorageStats() {
    const localData = await chrome.storage.local.get(null);
    const syncData = await chrome.storage.sync.get(null);

    // 估算大小（JSON 字符串长度）
    const localSize = JSON.stringify(localData).length;
    const syncSize = JSON.stringify(syncData).length;

    const meta = await chrome.storage.local.get('repos_meta');
    const repoCount = meta.repos_meta?.totalCount || 0;

    return {
      localBytes: localSize,
      syncBytes: syncSize,
      repoCount,
      localSizeFormatted: this._formatBytes(localSize),
      syncSizeFormatted: this._formatBytes(syncSize)
    };
  },

  _formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
};
