import { ICONS } from './icons';

export function buildShellMarkup(): string {
  return `
    <div class="stage-wrap">
      <canvas class="game-canvas" aria-label="DARKLINE Playfield"></canvas>

      <header class="hud-top" data-hud-top>
        <div class="hud-pill">
          <span class="hud-room-label" data-hud-room></span>
          <span class="hud-sep" aria-hidden="true">•</span>
          <div class="charges-row" data-hud-charges></div>
          <span class="hud-lives hidden" data-hud-lives></span>
        </div>
        <div class="hud-actions">
          <button type="button" class="icon-btn" data-btn-sound>${ICONS.soundOn}</button>
          <button type="button" class="icon-btn" data-btn-haptics>${ICONS.haptics}</button>
          <button type="button" class="icon-btn" data-btn-pause>${ICONS.pause}</button>
        </div>
      </header>

      <div class="fuse-wrap" data-fuse-wrap>
        <div class="fuse-track">
          <div class="fuse-fill" data-fuse-fill></div>
        </div>
        <span class="fuse-mult" data-fuse-mult>2.0x</span>
      </div>

      <section class="overlay" data-screen="menu">
        <div class="card card-hero">
          <div class="hero-emblem">${ICONS.logoCrest}</div>
          <h1 class="title-logo" data-i18n="appTitle"></h1>
          <p class="subtitle" data-i18n="subtitle"></p>
          <div class="stats-bar" data-menu-stats></div>
          <div class="btn-stack">
            <button type="button" class="btn-primary with-icon" data-action="play-campaign">
              ${ICONS.play}<span data-i18n="menu.continueCampaign"></span>
            </button>
            <button type="button" class="btn-secondary with-icon" data-action="open-chapters">
              ${ICONS.grid}<span data-i18n="menu.selectVault"></span>
            </button>
            <button type="button" class="btn-primary gold with-icon" data-action="play-daily"></button>
            <button type="button" class="btn-secondary with-icon" data-action="play-endless"></button>
            <div class="btn-row">
              <button type="button" class="btn-secondary with-icon compact" data-action="open-gear">
                ${ICONS.trophy}<span data-i18n="menu.gearAndTrophies"></span>
              </button>
              <button type="button" class="btn-secondary with-icon compact" data-action="open-settings">
                ${ICONS.settings}<span data-i18n="menu.settings"></span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="overlay hidden" data-screen="chapters">
        <div class="card">
          <div class="modal-head">
            <h2 class="result-title" data-i18n="chapters.title"></h2>
            <p class="modal-kicker" data-chapter-mood></p>
          </div>
          <div class="chapter-tabs-grid" data-chapter-tabs></div>
          <div class="vault-grid" data-vault-grid></div>
          <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
        </div>
      </section>

      <section class="overlay hidden" data-screen="gear">
        <div class="card">
          <h2 class="result-title" data-i18n="gear.title"></h2>
          <div class="rank-panel" data-gear-rank></div>
          <div class="segmented-tabs">
            <button type="button" class="seg-tab" data-gear-tab="cosmetics" data-i18n="gear.cosmeticsTab"></button>
            <button type="button" class="seg-tab" data-gear-tab="trophies" data-i18n="gear.trophiesTab"></button>
          </div>
          <div class="list-scroll" data-gear-list></div>
          <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
        </div>
      </section>

      <section class="overlay hidden" data-screen="settings"></section>

      <section class="overlay hidden" data-screen="pause">
        <div class="card card-compact">
          <h2 class="result-title" data-i18n="pause.title"></h2>
          <p class="subtitle" data-i18n="pause.sub"></p>
          <div class="btn-stack">
            <button type="button" class="btn-primary with-icon" data-action="resume">
              ${ICONS.play}<span data-i18n="pause.resume"></span>
            </button>
            <button type="button" class="btn-secondary with-icon" data-action="retry">
              ${ICONS.retry}<span data-i18n="pause.retry"></span>
            </button>
            <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
          </div>
        </div>
      </section>

      <section class="overlay bottom-sheet hidden" data-screen="fail">
        <div class="card card-sheet card-fail">
          <h2 class="result-title fail" data-fail-title></h2>
          <p class="subtitle" data-fail-sub></p>
          <div class="btn-stack">
            <button type="button" class="btn-primary danger with-icon" data-action="retry">
              ${ICONS.retry}<span data-i18n="fail.retry"></span>
            </button>
            <button type="button" class="btn-secondary hidden" data-action="activate-assist" data-i18n="fail.assistBtn"></button>
            <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
          </div>
        </div>
      </section>

      <section class="overlay bottom-sheet hidden" data-screen="clear">
        <div class="card card-sheet card-clear">
          <h2 class="result-title win" data-clear-title></h2>
          <div class="stars-row" data-clear-stars>★★★</div>
          <div class="phantom-badge hidden" data-phantom-badge data-i18n="clear.phantomBadge"></div>
          <div class="score-lines" data-score-lines></div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-action="next"></button>
            <div class="btn-row">
              <button type="button" class="btn-secondary with-icon compact" data-action="share-card">
                ${ICONS.share}<span data-i18n="clear.sharePng"></span>
              </button>
              <button type="button" class="btn-secondary with-icon compact" data-action="copy-ghost">
                ${ICONS.ghost}<span data-i18n="clear.copyGhost"></span>
              </button>
            </div>
            <button type="button" class="btn-secondary with-icon" data-action="retry">
              ${ICONS.retry}<span data-i18n="clear.replayBetter"></span>
            </button>
            <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
          </div>
        </div>
      </section>

      <section class="overlay hidden" data-screen="endless-choice">
        <div class="card card-compact">
          <h2 class="result-title win" data-i18n="endless.title"></h2>
          <p class="subtitle" data-endless-summary></p>
          <div class="btn-stack">
            <button type="button" class="btn-primary gold" data-action="endless-extract" data-i18n="endless.extract"></button>
            <button type="button" class="btn-primary" data-action="endless-deeper" data-i18n="endless.deeper"></button>
          </div>
        </div>
      </section>

      <div class="system-banner hidden" data-system-banner></div>
      <div class="toast hidden" data-toast></div>
    </div>
  `;
}
