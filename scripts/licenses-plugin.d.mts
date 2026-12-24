import type { Plugin } from 'vite';

export function readGhostscriptVersion(root: string): { version: string; tag: string };
export function buildLicenseText(root: string, sourceCodeUrl?: string): string;
export function licensesPlugin(options: { sourceCodeUrl: string }): Plugin;
