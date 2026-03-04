/**
 * Repository Card Component
 * 生成仓库卡片 HTML
 */

export function createRepoCard(repo, onAction) {
  const language = repo.language || 'Unknown';
  const languageClass = getLanguageClass(language);
  const tags = (repo.tags || []).slice(0, 3);

  return `
    <article class="repo-card" data-repo="${escapeHtml(repo.fullName)}">
      <div class="repo-card-header">
        <a href="${escapeHtml(repo.url)}" class="repo-name" data-action="open">
          <span class="repo-owner">${escapeHtml(repo.fullName.split('/')[0])}</span>
          <span class="separator">/</span>
          <span>${escapeHtml(repo.name)}</span>
        </a>
      </div>

      ${repo.description ? `
        <p class="repo-description">${escapeHtml(repo.description)}</p>
      ` : ''}

      <div class="repo-meta">
        <div class="repo-meta-item">
          <span class="language-dot ${languageClass}"></span>
          <span>${escapeHtml(language)}</span>
        </div>
        <div class="repo-meta-item">
          <svg viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z"/>
          </svg>
          <span>${formatNumber(repo.stars)}</span>
        </div>
      </div>

      ${tags.length > 0 ? `
        <div class="repo-tags">
          ${tags.map(tag => `
            <span class="repo-tag" data-action="filterByTag" data-tag="${escapeHtml(tag)}">
              ${escapeHtml(tag)}
            </span>
          `).join('')}
          <button class="add-tag-btn-small" data-action="editTags">+</button>
        </div>
      ` : `
        <div class="repo-tags">
          <button class="add-tag-btn-small" data-action="editTags">+ 添加标签</button>
        </div>
      `}
    </article>
  `.trim();
}

// Attach event listeners to repo cards
export function attachRepoCardListeners(container, onAction) {
  container.addEventListener('click', (e) => {
    const card = e.target.closest('.repo-card');
    if (!card) return;

    const repo = JSON.parse(card.dataset.repo || '{}');

    // Handle link clicks
    if (e.target.closest('a[href]')) {
      e.preventDefault();
      onAction('open', repo);
      return;
    }

    // Handle action buttons
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      const data = actionBtn.dataset.tag || null;
      onAction(action, repo, data);
    }
  });
}

function getLanguageClass(language) {
  const langMap = {
    'JavaScript': 'lang-javascript',
    'TypeScript': 'lang-typescript',
    'Python': 'lang-python',
    'Java': 'lang-java',
    'Go': 'lang-go',
    'Rust': 'lang-rust',
    'C++': 'lang-cpp',
    'Ruby': 'lang-ruby',
    'PHP': 'lang-php',
    'Swift': 'lang-swift',
    'Kotlin': 'lang-kotlin',
    'HTML': 'lang-html',
    'CSS': 'lang-css',
    'Shell': 'lang-shell'
  };
  return langMap[language] || 'lang-default';
}

function formatNumber(num) {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
