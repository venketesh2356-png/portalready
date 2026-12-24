import type { Plugin } from 'vite';

export function buildSitemap(siteUrl: string, presetIds: string[]): string;
export function buildRobots(siteUrl: string): string;
export function siteFilesPlugin(options: { siteUrl: string; presetIds: string[] }): Plugin;
