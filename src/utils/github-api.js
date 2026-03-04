/**
 * GitHub API Wrapper
 * 封装 GitHub REST API 调用
 */

const GITHUB_API_BASE = 'https://api.github.com';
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

export const githubAPI = {
  /**
   * Fetch all starred repositories for the authenticated user
   * Handles pagination automatically
   */
  async fetchStarredRepositories(token) {
    const repositories = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      try {
        const response = await fetchWithTimeout(
          `${GITHUB_API_BASE}/user/starred?page=${page}&per_page=100`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/vnd.github.v3+json',
              'User-Agent': 'GitHub-Stars-Manager-Extension'
            }
          }
        );

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error('GitHub Token 无效或已过期');
          } else if (response.status === 403) {
            throw new Error('API 速率限制，请稍后再试');
          } else if (response.status === 404) {
            throw new Error('未找到 starred 仓库');
          }
          throw new Error(`GitHub API 错误: ${response.status}`);
        }

        const data = await response.json();

        if (Array.isArray(data) && data.length > 0) {
          repositories.push(...data.map(this.transformRepoData));
          page++;
          hasMore = data.length === 100;
        } else {
          hasMore = false;
        }
      } catch (error) {
        console.error(`Error fetching page ${page}:`, error);
        throw error;
      }
    }

    return repositories;
  },

  /**
   * Transform GitHub API response to our storage format
   */
  transformRepoData(apiData) {
    return {
      id: apiData.id,
      name: apiData.name,
      fullName: apiData.full_name,
      description: apiData.description || '',
      language: apiData.language || '',
      stars: apiData.stargazers_count,
      url: apiData.html_url,
      avatarUrl: apiData.owner?.avatar_url || '',
      tags: [], // Will be populated from existing storage
      starredAt: apiData.starred_at || new Date().toISOString()
    };
  },

  /**
   * Validate a GitHub token
   */
  async validateToken(token) {
    try {
      const response = await fetchWithTimeout(`${GITHUB_API_BASE}/user`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'GitHub-Stars-Manager-Extension'
        }
      });

      if (!response.ok) {
        return { valid: false, error: `Token 无效 (${response.status})` };
      }

      const userData = await response.json();
      return {
        valid: true,
        username: userData.login,
        avatar: userData.avatar_url
      };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  },

  /**
   * Get user profile info
   */
  async getUserProfile(token) {
    try {
      const response = await fetchWithTimeout(`${GITHUB_API_BASE}/user`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'GitHub-Stars-Manager-Extension'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch user: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching user profile:', error);
      throw error;
    }
  }
};
