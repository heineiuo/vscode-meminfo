'use strict';

const vscode = require('vscode');
const { SidebarProvider } = require('./lib/sidebar');
const chartPanel = require('./lib/chartPanel');
const poller = require('./lib/poller');
const db = require('./lib/db');

function activate(context) {
  // Initialize DB in VS Code's global storage directory
  const storagePath = context.globalStorageUri.fsPath;
  db.init(storagePath);

  // Verify node:sqlite availability early and surface a useful error
  try {
    db.getFilterOptions();
  } catch (e) {
    if (e.message.includes('node:sqlite')) {
      vscode.window.showErrorMessage(
        'meminfo: ' + e.message +
        ' You may need to update VS Code.',
      );
    }
    // Non-fatal — extension still registers views, just DB queries will fail until resolved
  }

  const sidebar = new SidebarProvider(context);

  // Wire up sidebar → chart panel (strip the 'type' field so chartPanel controls its own message type)
  sidebar._onOpenChart = ({ type: _t, ...state }) => { chartPanel.show(context, state); };
  sidebar._onFilterUpdate = ({ type: _t, ...state }) => { chartPanel.update(state); };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('meminfo.sidebar', sidebar, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    { dispose: () => { poller.stop(); db.close(); } },
  );
}

function deactivate() {
  poller.stop();
  db.close();
}

module.exports = { activate, deactivate };
