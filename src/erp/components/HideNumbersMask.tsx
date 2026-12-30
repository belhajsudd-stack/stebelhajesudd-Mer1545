import React, { useEffect, useRef } from 'react';
import { useApp } from '../store';

// Matches formatted monetary amounts like:
// "12 345,67 DH", "19,444 درهم", "-1,550 درهم", "+500 DH", "100.00 MAD", "2 500 DHS"
const MONEY_REGEX =
  /([+\-−]?\s?\d[\d\s.,\u00A0\u202F]*)\s?(DH|DHS|MAD|درهم)/gi;

const SKIP_TAGS = new Set([
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
]);

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  // Never mask inside official A4 print portals or AI chat panel
  if (
    el.closest('.mx-print-portal') ||
    el.closest('[data-hide-numbers-exempt="true"]') ||
    el.closest('[data-ai-chat="true"]') ||
    el.closest('header')
  ) {
    return true;
  }
  return false;
}

/**
 * Non-destructive global monetary amount masker.
 * Replaces DH / درهم / MAD amounts with **** while keeping quantities intact.
 * Remembers every original text node in a WeakMap and restores immediately when toggled off.
 */
export const HideNumbersMask: React.FC = () => {
  const { hideNumbers } = useApp();
  const originalsRef = useRef<WeakMap<Text, string>>(new WeakMap());

  useEffect(() => {
    const originals = originalsRef.current;

    const maskTextNode = (node: Text) => {
      if (shouldSkipElement(node.parentElement)) return;
      const current = node.nodeValue;
      if (!current || !MONEY_REGEX.test(current)) return;
      MONEY_REGEX.lastIndex = 0;

      // Save pristine original before first mask (or update if React rewrote a new number)
      if (!current.includes('****')) {
        originals.set(node, current);
      }

      const source = current.includes('****')
        ? originals.get(node) ?? current
        : current;
      const masked = source.replace(MONEY_REGEX, (_match, _num, curr) => `**** ${curr}`);
      if (masked !== current) {
        node.nodeValue = masked;
      }
    };

    const restoreAll = () => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n = walker.nextNode();
      while (n) {
        const textNode = n as Text;
        const orig = originals.get(textNode);
        if (orig !== undefined && textNode.nodeValue?.includes('****')) {
          textNode.nodeValue = orig;
        }
        n = walker.nextNode();
      }
    };

    if (!hideNumbers) {
      document.body.classList.remove('mx-hide-numbers');
      restoreAll();
      return;
    }

    document.body.classList.add('mx-hide-numbers');

    const scanSubtree = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        maskTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const el = root as Element;
      if (shouldSkipElement(el)) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n = walker.nextNode();
      while (n) {
        maskTextNode(n as Text);
        n = walker.nextNode();
      }
    };

    scanSubtree(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData') {
          const textNode = m.target as Text;
          // Avoid infinite loop: only mask if it still has unmasked currency numbers
          if (textNode.nodeValue && !textNode.nodeValue.includes('****')) {
            maskTextNode(textNode);
          }
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((added) => scanSubtree(added));
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      document.body.classList.remove('mx-hide-numbers');
      restoreAll();
    };
  }, [hideNumbers]);

  return null;
};
