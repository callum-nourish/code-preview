import type { App } from 'obsidian';
import {
  MarkdownRenderer,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  normalizePath
} from 'obsidian';
import * as fs from 'fs/promises';
import * as path from 'path';

interface CodePreviewSettings {
  filePath: string;
  startLine: number;
  endLine: number;
  showLineNumbers: boolean;
}

const DEFAULT_SETTINGS: CodePreviewSettings = {
  filePath: '',
  startLine: 1,
  endLine: 0,
  showLineNumbers: true
};

interface PreviewRequest {
  filePath: string;
  startLine?: number;
  endLine?: number;
  showLineNumbers?: boolean;
}

class CodePreviewModal extends Modal {
  constructor(
    app: App,
    private readonly markdown: string,
    private readonly header: string,
    private readonly plugin: Plugin
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('div', { cls: 'code-preview-heading', text: this.header });
    const container = contentEl.createDiv({ cls: 'code-preview-content' });

    MarkdownRenderer.renderMarkdown(
      this.markdown,
      container,
      '',
      this.plugin
    ).catch((err) => console.error('Failed to render preview', err));
  }

  onClose() {
    this.contentEl.empty();
  }
}

class CodePreviewPrompt extends Modal {
  private pathInput!: HTMLInputElement;
  private startInput!: HTMLInputElement;
  private endInput!: HTMLInputElement;
  private lineNumbers = true;

  constructor(
    app: App,
    private readonly defaults: CodePreviewSettings,
    private readonly onSubmit: (request: PreviewRequest) => void
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h2', { text: 'Code Preview' });

    new Setting(contentEl)
      .setName('File path')
      .setDesc('Relative to vault (e.g., src/index.ts) or absolute path.')
      .addText((text) => {
        this.pathInput = text.inputEl;
        text.setPlaceholder('path/to/file');
        if (this.defaults.filePath) text.setValue(this.defaults.filePath);
      });

    new Setting(contentEl)
      .setName('Start line')
      .addText((text) => {
        this.startInput = text.inputEl;
        text.setPlaceholder('1');
        text.inputEl.type = 'number';
        text.inputEl.min = '1';
        text.setValue(String(this.defaults.startLine));
      });

    new Setting(contentEl)
      .setName('End line')
      .setDesc('Leave empty to preview to the end of the file.')
      .addText((text) => {
        this.endInput = text.inputEl;
        text.inputEl.type = 'number';
        text.inputEl.min = '0';
        if (this.defaults.endLine > 0) {
          text.setValue(String(this.defaults.endLine));
        }
      });

    new Setting(contentEl)
      .setName('Show line numbers')
      .addToggle((toggle) => {
        this.lineNumbers = this.defaults.showLineNumbers;
        toggle.setValue(this.defaults.showLineNumbers);
        toggle.onChange((value) => (this.lineNumbers = value));
      });

    const submit = contentEl.createEl('button', { text: 'Preview' });
    submit.addEventListener('click', () => this.handleSubmit());
  }

  private handleSubmit() {
    const filePath = this.pathInput.value.trim();
    const startLine = Number(this.startInput.value) || 1;
    const endLine = Number(this.endInput.value) || 0;
    const showLineNumbers = this.lineNumbers;

    if (!filePath) {
      new Notice('Please enter a file path.');
      return;
    }

    this.onSubmit({ filePath, startLine, endLine, showLineNumbers });
    this.close();
  }
}

export default class CodePreviewPlugin extends Plugin {
  settings: CodePreviewSettings = DEFAULT_SETTINGS;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: 'preview-code-snippet',
      name: 'Preview code by path',
      callback: () => {
        new CodePreviewPrompt(this.app, this.settings, (request) => this.preview(request)).open();
      }
    });

    this.addSettingTab(new CodePreviewSettingTab(this.app, this));
  }

  async preview({ filePath, startLine, endLine, showLineNumbers }: PreviewRequest) {
    try {
      const resolvedPath = this.resolvePath(filePath);
      const contents = await this.readFile(resolvedPath, this.isAbsolute(filePath));

      const lines = contents.split(/\r?\n/);
      const start = Math.max(1, startLine ?? this.settings.startLine);
      const end = endLine && endLine > 0 ? endLine : lines.length;
      if (start > lines.length) {
        new Notice('Start line exceeds file length.');
        return;
      }

      const snippetLines = lines.slice(start - 1, end);
      const language = this.getLanguageFromExt(resolvedPath);
      const withNumbers = showLineNumbers ?? this.settings.showLineNumbers;
      const snippet = withNumbers
        ? this.addLineNumbers(snippetLines, start).join('\n')
        : snippetLines.join('\n');

      const markdown = `\`\`\`${language}\n${snippet}\n\`\`\``;
      const header = `${resolvedPath} (lines ${start}-${end})`;

      new CodePreviewModal(this.app, markdown, header, this).open();
    } catch (error) {
      console.error(error);
      new Notice('Unable to load file for preview.');
    }
  }

  private isAbsolute(filePath: string): boolean {
    return path.isAbsolute(filePath);
  }

  private resolvePath(filePath: string): string {
    if (this.isAbsolute(filePath)) return filePath;
    return normalizePath(filePath);
  }

  private async readFile(resolvedPath: string, isAbsolutePath: boolean): Promise<string> {
    if (isAbsolutePath) {
      return fs.readFile(resolvedPath, 'utf8');
    }
    return this.app.vault.adapter.read(resolvedPath);
  }

  private getLanguageFromExt(resolvedPath: string): string {
    const ext = path.extname(resolvedPath).toLowerCase();
    if (ext === '.rb') return 'ruby';
    if (ext === '.vue') return 'vue';
    return ext.replace('.', '') || 'plaintext';
  }

  private addLineNumbers(lines: string[], start: number): string[] {
    const width = String(start + lines.length - 1).length;
    return lines.map((line, index) => `${String(start + index).padStart(width, ' ')} | ${line}`);
  }

  onunload() {}

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class CodePreviewSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: CodePreviewPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Code Preview' });

    new Setting(containerEl)
      .setName('Default file path')
      .addText((text) => {
        text.setPlaceholder('path/to/file');
        text.setValue(this.plugin.settings.filePath);
        text.onChange(async (value) => {
          this.plugin.settings.filePath = value.trim();
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Default start line')
      .addText((text) => {
        text.inputEl.type = 'number';
        text.inputEl.min = '1';
        text.setValue(String(this.plugin.settings.startLine));
        text.onChange(async (value) => {
          const parsed = Number(value) || 1;
          this.plugin.settings.startLine = parsed;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Default end line')
      .setDesc('0 means until the end of the file.')
      .addText((text) => {
        text.inputEl.type = 'number';
        text.inputEl.min = '0';
        text.setValue(String(this.plugin.settings.endLine));
        text.onChange(async (value) => {
          const parsed = Number(value) || 0;
          this.plugin.settings.endLine = parsed;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Show line numbers by default')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showLineNumbers);
        toggle.onChange(async (value) => {
          this.plugin.settings.showLineNumbers = value;
          await this.plugin.saveSettings();
        });
      });
  }
}
