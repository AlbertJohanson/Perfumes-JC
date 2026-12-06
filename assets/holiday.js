import { Component } from '@theme/component';

const MOTION_PAUSED_KEY = 'holiday-motion-paused';
const INTRO_DISMISS_EVENTS = ['keydown', 'wheel', 'touchmove', 'focusin'];
const INTRO_CLOSING_ANIMATIONS = ['holiday-intro-exit', 'holiday-intro-leave'];

/**
 * Reads the visitor's stored choice for decorative holiday motion.
 * @returns {boolean} Whether the visitor paused holiday animations.
 */
function isMotionPausedByVisitor() {
  try {
    return localStorage.getItem(MOTION_PAUSED_KEY) === 'true';
  } catch {
    // Storage can be blocked; motion then follows the default.
    return false;
  }
}

/**
 * Seasonal hero that owns its decorative motion state.
 *
 * Snow, lights, and baubles pause while `data-holiday-motion="paused"` is set. The toggle
 * mirrors that state through `aria-pressed`, and the choice persists across pages.
 *
 * @typedef {object} HolidayHeroRefs
 * @property {HTMLButtonElement} [motionToggle] - Pauses or resumes decorative motion.
 *
 * @extends {Component<HolidayHeroRefs>}
 */
class HolidayHeroComponent extends Component {
  connectedCallback() {
    super.connectedCallback();
    this.#render(isMotionPausedByVisitor());
  }

  updatedCallback() {
    super.updatedCallback();
    this.#render(isMotionPausedByVisitor());
  }

  /**
   * Pauses or resumes decorative motion and remembers the choice.
   * @param {Event} _event - Click event from the motion toggle.
   */
  toggleMotion(_event) {
    const paused = this.dataset.holidayMotion !== 'paused';

    try {
      localStorage.setItem(MOTION_PAUSED_KEY, String(paused));
    } catch {
      // Storage can be blocked; the choice then lasts for this page view.
    }

    this.#render(paused);
  }

  /**
   * @param {boolean} paused - Whether decorative motion is paused.
   */
  #render(paused) {
    this.dataset.holidayMotion = paused ? 'paused' : 'playing';
    this.refs.motionToggle?.setAttribute('aria-pressed', String(paused));
  }
}

/**
 * Full-screen holiday greeting that plays once per visit.
 *
 * The section's inline script opens this manual popover while the page parses, so the page
 * never flashes underneath it. This component closes the greeting when its CSS timeline
 * ends, dismisses it early on any visitor input, and previews it in the theme editor when
 * the section is selected. The greeting is decorative and hidden from assistive technology.
 */
class HolidayIntroComponent extends Component {
  /** @type {AbortController | undefined} */
  #connection;

  /** @type {AbortController | undefined} */
  #dismissal;

  connectedCallback() {
    super.connectedCallback();

    this.#connection = new AbortController();
    const { signal } = this.#connection;

    this.addEventListener('animationend', this.#handleAnimationEnd, { signal });
    this.addEventListener('click', this.#handleVisitorInput, { signal });

    if (Shopify.designMode) {
      document.addEventListener('shopify:section:select', this.#handleSectionSelect, { signal });
      document.addEventListener('shopify:section:load', this.#handleSectionSelect, { signal });
      document.addEventListener('shopify:section:deselect', this.#handleSectionDeselect, { signal });
    }

    if (!this.#isOpen) return;

    // The CSS timeline may have finished before this module loaded.
    if (getComputedStyle(this).visibility === 'hidden') {
      this.#close();
    } else {
      this.#listenForDismissal();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#connection?.abort();
    this.#dismissal?.abort();
  }

  /**
   * Plays the greeting from the beginning.
   */
  play() {
    if (typeof this.showPopover !== 'function') return;

    delete this.dataset.leaving;

    // Reopening restarts every CSS animation in the timeline.
    if (this.#isOpen) this.hidePopover();
    this.showPopover();
    this.#listenForDismissal();
  }

  /**
   * Fades the greeting out before its timeline ends.
   */
  dismiss() {
    if (!this.#isOpen || this.dataset.leaving === 'true') return;

    this.dataset.leaving = 'true';
  }

  get #isOpen() {
    return this.matches(':popover-open');
  }

  #listenForDismissal() {
    this.#dismissal?.abort();
    this.#dismissal = new AbortController();

    for (const type of INTRO_DISMISS_EVENTS) {
      document.addEventListener(type, this.#handleVisitorInput, { signal: this.#dismissal.signal, passive: true });
    }
  }

  #close() {
    this.#dismissal?.abort();
    delete this.dataset.leaving;

    if (this.#isOpen) this.hidePopover();
  }

  #handleVisitorInput = () => {
    this.dismiss();
  };

  /**
   * @param {AnimationEvent} event - Animation end event from the greeting or its artwork.
   */
  #handleAnimationEnd = (event) => {
    if (event.target !== this || !INTRO_CLOSING_ANIMATIONS.includes(event.animationName)) return;

    this.#close();
  };

  /**
   * @param {Event} event - Theme editor section event.
   */
  #handleSectionSelect = (event) => {
    if (!(event instanceof CustomEvent) || event.detail?.sectionId !== this.dataset.sectionId) return;

    this.play();
  };

  /**
   * @param {Event} event - Theme editor section event.
   */
  #handleSectionDeselect = (event) => {
    if (!(event instanceof CustomEvent) || event.detail?.sectionId !== this.dataset.sectionId) return;

    this.#close();
  };
}

if (!customElements.get('holiday-hero-component')) {
  customElements.define('holiday-hero-component', HolidayHeroComponent);
}

if (!customElements.get('holiday-intro-component')) {
  customElements.define('holiday-intro-component', HolidayIntroComponent);
}
