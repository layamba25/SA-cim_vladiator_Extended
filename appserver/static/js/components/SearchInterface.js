/**
 * Enhanced Search Interface Component
 * Integrates QueryBuilder, SyntaxHighlighter, and FieldAutocomplete for advanced search capabilities
 */

define([
  "jquery",
  "underscore",
  "splunkjs/mvc",
  "./QueryBuilder",
  "./SyntaxHighlighter",
  "./FieldAutocomplete",
], function ($, _, mvc, QueryBuilder, SyntaxHighlighter, FieldAutocomplete) {
  "use strict";

  class SearchInterface {
    constructor(options = {}) {
      this.options = {
        containerId: options.containerId || "search-interface",
        dataModelManager: options.dataModelManager || null,
        searchEngine: options.searchEngine || null,
        onSearchExecute: options.onSearchExecute || null,
        onQueryChange: options.onQueryChange || null,
        enableAdvancedMode: options.enableAdvancedMode !== false,
        enableQueryBuilder: options.enableQueryBuilder !== false,
        enableSyntaxHighlighter: options.enableSyntaxHighlighter !== false,
        defaultMode: options.defaultMode || "builder", // 'builder' or 'editor'
        maxHistory: options.maxHistory || 50,
      };

      this.currentMode = this.options.defaultMode;
      this.queryHistory = [];
      this.bookmarks = [];
      this.currentQuery = "";
      this.validationResults = { errors: [], warnings: [] };

      // Component instances
      this.queryBuilder = null;
      this.syntaxHighlighter = null;
      this.fieldAutocomplete = null;

      this.initialize();
    }

    /**
     * Initialize the search interface
     */
    initialize() {
      this.createHTML();
      this.initializeComponents();
      this.bindEvents();
      this.loadUserPreferences();
      console.log("SearchInterface initialized");
    }

    /**
     * Create the HTML structure
     */
    createHTML() {
      const container = $(`#${this.options.containerId}`);
      if (container.length === 0) {
        console.error(`Container #${this.options.containerId} not found`);
        return;
      }

      const html = `
                <div class="search-interface-wrapper">
                    <!-- Search Interface Header -->
                    <div class="search-interface-header">
                        <div class="search-title">
                            <h3>
                                <i class="icon-search"></i>
                                Advanced Search Interface
                            </h3>
                            <div class="search-subtitle">
                                Build complex queries with visual tools or write SPL directly
                            </div>
                        </div>
                        
                        <div class="search-controls">
                            <div class="mode-selector">
                                <button type="button" class="mode-btn ${
                                  this.currentMode === "builder" ? "active" : ""
                                }" 
                                        data-mode="builder">
                                    <i class="icon-layers"></i>
                                    Query Builder
                                </button>
                                <button type="button" class="mode-btn ${
                                  this.currentMode === "editor" ? "active" : ""
                                }" 
                                        data-mode="editor">
                                    <i class="icon-code"></i>
                                    SPL Editor
                                </button>
                            </div>
                            
                            <div class="search-actions">
                                <button type="button" class="search-action-btn" id="search-history-btn" title="Query History">
                                    <i class="icon-clock"></i>
                                </button>
                                <button type="button" class="search-action-btn" id="search-bookmarks-btn" title="Bookmarks">
                                    <i class="icon-bookmark"></i>
                                </button>
                                <button type="button" class="search-action-btn" id="search-help-btn" title="Help">
                                    <i class="icon-help-circle"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Search Interface Content -->
                    <div class="search-interface-content">
                        <!-- Query Builder Mode -->
                        <div id="builder-mode" class="search-mode ${
                          this.currentMode === "builder" ? "active" : ""
                        }">
                            <div id="query-builder-container"></div>
                        </div>

                        <!-- SPL Editor Mode -->
                        <div id="editor-mode" class="search-mode ${
                          this.currentMode === "editor" ? "active" : ""
                        }">
                            <div id="syntax-highlighter-container"></div>
                        </div>

                        <!-- Search Results Preview -->
                        <div class="search-results-preview" id="search-results-preview" style="display: none;">
                            <h4>
                                <i class="icon-eye"></i>
                                Query Preview Results
                                <span class="result-count" id="preview-result-count"></span>
                            </h4>
                            <div class="preview-content" id="preview-content">
                                <!-- Preview results will be displayed here -->
                            </div>
                        </div>
                    </div>

                    <!-- Search Interface Footer -->
                    <div class="search-interface-footer">
                        <div class="search-status">
                            <div class="validation-status" id="validation-status">
                                <i class="icon-check-circle"></i>
                                <span id="validation-message">Ready</span>
                            </div>
                            
                            <div class="search-stats">
                                <span id="query-complexity" class="stat-item">Complexity: Simple</span>
                                <span id="estimated-time" class="stat-item">Est. Time: < 1s</span>
                                <span id="estimated-events" class="stat-item">Est. Events: Unknown</span>
                            </div>
                        </div>
                        
                        <div class="search-execution">
                            <div class="execution-options">
                                <label class="option-checkbox">
                                    <input type="checkbox" id="enable-preview" checked>
                                    <span>Preview results</span>
                                </label>
                                <label class="option-checkbox">
                                    <input type="checkbox" id="auto-save-history" checked>
                                    <span>Save to history</span>
                                </label>
                            </div>
                            
                            <div class="execution-buttons">
                                <button type="button" class="btn btn-outline" id="preview-search-btn" disabled>
                                    <i class="icon-eye"></i>
                                    Preview
                                </button>
                                <button type="button" class="btn btn-primary" id="execute-search-btn" disabled>
                                    <i class="icon-play"></i>
                                    Execute Search
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Search History Modal -->
                    <div class="search-modal" id="history-modal" style="display: none;">
                        <div class="modal-overlay"></div>
                        <div class="modal-content">
                            <div class="modal-header">
                                <h4>Query History</h4>
                                <button type="button" class="modal-close" data-modal="history-modal">
                                    <i class="icon-x"></i>
                                </button>
                            </div>
                            <div class="modal-body">
                                <div class="history-search">
                                    <input type="text" id="history-search-input" placeholder="Search history..." />
                                </div>
                                <div class="history-list" id="history-list">
                                    <!-- History items will be populated here -->
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Bookmarks Modal -->
                    <div class="search-modal" id="bookmarks-modal" style="display: none;">
                        <div class="modal-overlay"></div>
                        <div class="modal-content">
                            <div class="modal-header">
                                <h4>Query Bookmarks</h4>
                                <button type="button" class="modal-close" data-modal="bookmarks-modal">
                                    <i class="icon-x"></i>
                                </button>
                            </div>
                            <div class="modal-body">
                                <div class="bookmark-controls">
                                    <button type="button" class="btn btn-primary" id="save-bookmark-btn">
                                        <i class="icon-plus"></i>
                                        Save Current Query
                                    </button>
                                </div>
                                <div class="bookmarks-list" id="bookmarks-list">
                                    <!-- Bookmark items will be populated here -->
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Help Modal -->
                    <div class="search-modal" id="help-modal" style="display: none;">
                        <div class="modal-overlay"></div>
                        <div class="modal-content modal-large">
                            <div class="modal-header">
                                <h4>Search Interface Help</h4>
                                <button type="button" class="modal-close" data-modal="help-modal">
                                    <i class="icon-x"></i>
                                </button>
                            </div>
                            <div class="modal-body">
                                <div class="help-content">
                                    <div class="help-section">
                                        <h5>Query Builder Mode</h5>
                                        <ul>
                                            <li>Select a data model to begin</li>
                                            <li>Choose fields to include in results</li>
                                            <li>Add filters to refine your search</li>
                                            <li>Configure statistical operations and sorting</li>
                                        </ul>
                                    </div>
                                    
                                    <div class="help-section">
                                        <h5>SPL Editor Mode</h5>
                                        <ul>
                                            <li>Write SPL queries directly with syntax highlighting</li>
                                            <li>Get real-time validation and error checking</li>
                                            <li>Use autocomplete for commands and functions</li>
                                            <li>Format queries automatically with Ctrl+Enter</li>
                                        </ul>
                                    </div>
                                    
                                    <div class="help-section">
                                        <h5>Keyboard Shortcuts</h5>
                                        <ul>
                                            <li><kbd>Ctrl+Enter</kbd> - Execute search</li>
                                            <li><kbd>Ctrl+Shift+F</kbd> - Format query</li>
                                            <li><kbd>Ctrl+H</kbd> - Show history</li>
                                            <li><kbd>Ctrl+B</kbd> - Show bookmarks</li>
                                            <li><kbd>Ctrl+/</kbd> - Toggle mode</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

      container.html(html);
      this.cacheElements();
    }

    /**
     * Cache DOM elements
     */
    cacheElements() {
      this.$wrapper = $(".search-interface-wrapper");
      this.$modeButtons = $(".mode-btn");
      this.$builderMode = $("#builder-mode");
      this.$editorMode = $("#editor-mode");
      this.$previewBtn = $("#preview-search-btn");
      this.$executeBtn = $("#execute-search-btn");
      this.$validationStatus = $("#validation-status");
      this.$validationMessage = $("#validation-message");
      this.$queryComplexity = $("#query-complexity");
      this.$estimatedTime = $("#estimated-time");
      this.$estimatedEvents = $("#estimated-events");
      this.$previewResultCount = $("#preview-result-count");
      this.$previewContent = $("#preview-content");
    }

    /**
     * Initialize components
     */
    initializeComponents() {
      // Initialize Query Builder
      if (this.options.enableQueryBuilder) {
        this.queryBuilder = new QueryBuilder({
          containerId: "query-builder-container",
          dataModelManager: this.options.dataModelManager,
          searchEngine: this.options.searchEngine,
          onQueryChange: this.onQueryChange.bind(this),
          onValidationChange: this.onValidationChange.bind(this),
        });
      }

      // Initialize Syntax Highlighter
      if (this.options.enableSyntaxHighlighter) {
        this.syntaxHighlighter = new SyntaxHighlighter({
          containerId: "syntax-highlighter-container",
          enableLineNumbers: true,
          enableErrorHighlighting: true,
          enableAutoComplete: true,
          theme: "default",
        });

        // Bind syntax highlighter events
        this.syntaxHighlighter.$input.on("input", () => {
          const query = this.syntaxHighlighter.getQuery();
          this.onQueryChange(query);
        });
      }
    }

    /**
     * Bind event handlers
     */
    bindEvents() {
      // Mode switching
      this.$modeButtons.on("click", this.switchMode.bind(this));

      // Action buttons
      $("#search-history-btn").on("click", () =>
        this.showModal("history-modal")
      );
      $("#search-bookmarks-btn").on("click", () =>
        this.showModal("bookmarks-modal")
      );
      $("#search-help-btn").on("click", () => this.showModal("help-modal"));

      // Execution buttons
      this.$previewBtn.on("click", this.previewSearch.bind(this));
      this.$executeBtn.on("click", this.executeSearch.bind(this));

      // Modal controls
      $(".modal-close, .modal-overlay").on("click", this.hideModals.bind(this));
      $("#save-bookmark-btn").on("click", this.saveBookmark.bind(this));

      // History search
      $("#history-search-input").on("input", this.filterHistory.bind(this));

      // Keyboard shortcuts
      $(document).on("keydown", this.handleKeyboardShortcuts.bind(this));

      // Option checkboxes
      $("#enable-preview").on("change", this.updatePreviewOption.bind(this));
      $("#auto-save-history").on("change", this.updateHistoryOption.bind(this));
    }

    /**
     * Switch between builder and editor modes
     */
    switchMode(event) {
      const newMode = $(event.target).data("mode");

      if (newMode === this.currentMode) return;

      // Get current query before switching
      const currentQuery = this.getCurrentQuery();

      // Update mode
      this.currentMode = newMode;
      this.$modeButtons.removeClass("active");
      $(event.target).addClass("active");

      // Show/hide mode panels
      $(".search-mode").removeClass("active");
      $(`#${newMode}-mode`).addClass("active");

      // Sync query between modes
      if (currentQuery) {
        this.setQuery(currentQuery);
      }

      this.saveUserPreferences();
    }

    /**
     * Get current query from active mode
     */
    getCurrentQuery() {
      if (this.currentMode === "builder" && this.queryBuilder) {
        return this.queryBuilder.getQuery();
      } else if (this.currentMode === "editor" && this.syntaxHighlighter) {
        return this.syntaxHighlighter.getQuery();
      }
      return "";
    }

    /**
     * Set query in active mode
     */
    setQuery(query) {
      if (this.currentMode === "builder" && this.queryBuilder) {
        // For builder mode, we might need to parse the query
        // For now, just update the preview
        this.currentQuery = query;
      } else if (this.currentMode === "editor" && this.syntaxHighlighter) {
        this.syntaxHighlighter.setQuery(query);
      }
      this.currentQuery = query;
    }

    /**
     * Handle query changes from components
     */
    onQueryChange(query) {
      this.currentQuery = query;
      this.updateSearchButtons();
      this.updateQueryStats(query);

      if (this.options.onQueryChange) {
        this.options.onQueryChange(query);
      }

      // Auto-preview if enabled
      if ($("#enable-preview").is(":checked")) {
        this.debouncePreview(query);
      }
    }

    /**
     * Handle validation changes
     */
    onValidationChange(validation) {
      this.validationResults = validation;
      this.updateValidationStatus(validation);
    }

    /**
     * Update search button states
     */
    updateSearchButtons() {
      const hasQuery = this.currentQuery.trim().length > 0;
      const hasErrors = this.validationResults.errors.length > 0;

      this.$previewBtn.prop("disabled", !hasQuery);
      this.$executeBtn.prop("disabled", !hasQuery || hasErrors);
    }

    /**
     * Update validation status display
     */
    updateValidationStatus(validation) {
      this.$validationStatus.removeClass(
        "status-error status-warning status-success"
      );

      if (validation.errors.length > 0) {
        this.$validationStatus.addClass("status-error");
        this.$validationMessage.text(`${validation.errors.length} error(s)`);
      } else if (validation.warnings.length > 0) {
        this.$validationStatus.addClass("status-warning");
        this.$validationMessage.text(
          `${validation.warnings.length} warning(s)`
        );
      } else {
        this.$validationStatus.addClass("status-success");
        this.$validationMessage.text("Query valid");
      }
    }

    /**
     * Update query statistics
     */
    updateQueryStats(query) {
      // Calculate query complexity
      const complexity = this.calculateComplexity(query);
      this.$queryComplexity.text(`Complexity: ${complexity}`);

      // Estimate execution time
      const estimatedTime = this.estimateExecutionTime(query);
      this.$estimatedTime.text(`Est. Time: ${estimatedTime}`);

      // Estimate event count (placeholder)
      this.$estimatedEvents.text("Est. Events: Calculating...");
    }

    /**
     * Calculate query complexity
     */
    calculateComplexity(query) {
      if (!query) return "Simple";

      const pipeCount = (query.match(/\|/g) || []).length;
      const hasStats = /stats|timechart|chart/.test(query);
      const hasJoins = /join|append|union/.test(query);
      const hasLookups = /lookup|inputlookup/.test(query);

      if (hasJoins || hasLookups || pipeCount > 10) {
        return "Complex";
      } else if (hasStats || pipeCount > 5) {
        return "Moderate";
      } else {
        return "Simple";
      }
    }

    /**
     * Estimate execution time
     */
    estimateExecutionTime(query) {
      const complexity = this.calculateComplexity(query);

      switch (complexity) {
        case "Complex":
          return "10-60s";
        case "Moderate":
          return "5-15s";
        default:
          return "< 5s";
      }
    }

    /**
     * Debounced preview function
     */
    debouncePreview = _.debounce((query) => {
      this.previewSearch();
    }, 1000);

    /**
     * Preview search results
     */
    previewSearch() {
      const query = this.getCurrentQuery();
      if (!query) return;

      const previewQuery = query + " | head 5"; // Limit preview to 5 results

      if (this.options.searchEngine) {
        this.options.searchEngine
          .executeSearch("preview", previewQuery)
          .then((results) => {
            this.displayPreviewResults(results);
          })
          .catch((error) => {
            console.error("Preview failed:", error);
          });
      }
    }

    /**
     * Display preview results
     */
    displayPreviewResults(results) {
      if (results && results.results) {
        this.$previewResultCount.text(
          `(${results.results.length} of ${
            results.totalResults || "unknown"
          } results)`
        );

        // Create simple table
        let html = '<table class="preview-table"><thead><tr>';
        if (results.fields) {
          results.fields.forEach((field) => {
            html += `<th>${field}</th>`;
          });
        }
        html += "</tr></thead><tbody>";

        results.results.forEach((row) => {
          html += "<tr>";
          if (results.fields) {
            results.fields.forEach((field) => {
              html += `<td>${row[field] || ""}</td>`;
            });
          }
          html += "</tr>";
        });

        html += "</tbody></table>";
        this.$previewContent.html(html);
        $("#search-results-preview").show();
      }
    }

    /**
     * Execute search
     */
    executeSearch() {
      const query = this.getCurrentQuery();
      if (!query) return;

      // Add to history if enabled
      if ($("#auto-save-history").is(":checked")) {
        this.addToHistory(query);
      }

      if (this.options.onSearchExecute) {
        this.options.onSearchExecute(query);
      } else if (this.options.searchEngine) {
        this.options.searchEngine
          .executeSearch("main", query)
          .then((results) => {
            console.log("Search executed successfully:", results);
          })
          .catch((error) => {
            console.error("Search execution failed:", error);
          });
      }
    }

    /**
     * Add query to history
     */
    addToHistory(query) {
      if (!query || this.queryHistory.includes(query)) return;

      this.queryHistory.unshift({
        query: query,
        timestamp: new Date(),
        mode: this.currentMode,
      });

      // Limit history size
      if (this.queryHistory.length > this.options.maxHistory) {
        this.queryHistory = this.queryHistory.slice(0, this.options.maxHistory);
      }

      this.saveQueryHistory();
    }

    /**
     * Show modal
     */
    showModal(modalId) {
      if (modalId === "history-modal") {
        this.populateHistoryModal();
      } else if (modalId === "bookmarks-modal") {
        this.populateBookmarksModal();
      }

      $(`#${modalId}`).show();
    }

    /**
     * Hide all modals
     */
    hideModals() {
      $(".search-modal").hide();
    }

    /**
     * Populate history modal
     */
    populateHistoryModal() {
      const $list = $("#history-list");
      $list.empty();

      if (this.queryHistory.length === 0) {
        $list.html('<div class="empty-message">No query history found</div>');
        return;
      }

      this.queryHistory.forEach((item, index) => {
        const html = `
                    <div class="history-item" data-index="${index}">
                        <div class="history-query">${this.truncateQuery(
                          item.query
                        )}</div>
                        <div class="history-meta">
                            <span class="history-timestamp">${this.formatTimestamp(
                              item.timestamp
                            )}</span>
                            <span class="history-mode">${item.mode}</span>
                            <button type="button" class="history-load-btn" data-index="${index}">Load</button>
                        </div>
                    </div>
                `;
        $list.append(html);
      });

      // Bind load buttons
      $(".history-load-btn").on("click", (e) => {
        const index = $(e.target).data("index");
        this.loadFromHistory(index);
      });
    }

    /**
     * Load query from history
     */
    loadFromHistory(index) {
      const item = this.queryHistory[index];
      if (item) {
        this.setQuery(item.query);
        this.hideModals();
      }
    }

    /**
     * Save bookmark
     */
    saveBookmark() {
      const query = this.getCurrentQuery();
      if (!query) return;

      const name = prompt("Enter bookmark name:");
      if (name) {
        this.bookmarks.push({
          name: name,
          query: query,
          timestamp: new Date(),
          mode: this.currentMode,
        });
        this.saveBookmarks();
        this.populateBookmarksModal();
      }
    }

    /**
     * Handle keyboard shortcuts
     */
    handleKeyboardShortcuts(event) {
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case "Enter":
            event.preventDefault();
            this.executeSearch();
            break;
          case "h":
            if (event.shiftKey) {
              event.preventDefault();
              this.showModal("history-modal");
            }
            break;
          case "b":
            if (event.shiftKey) {
              event.preventDefault();
              this.showModal("bookmarks-modal");
            }
            break;
          case "/":
            event.preventDefault();
            this.toggleMode();
            break;
        }
      }
    }

    /**
     * Toggle between modes
     */
    toggleMode() {
      const newMode = this.currentMode === "builder" ? "editor" : "builder";
      $(`.mode-btn[data-mode="${newMode}"]`).click();
    }

    /**
     * Utility functions
     */
    truncateQuery(query) {
      return query.length > 100 ? query.substring(0, 100) + "..." : query;
    }

    formatTimestamp(timestamp) {
      return new Date(timestamp).toLocaleString();
    }

    /**
     * Save/load user preferences
     */
    saveUserPreferences() {
      const preferences = {
        defaultMode: this.currentMode,
        enablePreview: $("#enable-preview").is(":checked"),
        autoSaveHistory: $("#auto-save-history").is(":checked"),
      };
      localStorage.setItem(
        "searchInterface_preferences",
        JSON.stringify(preferences)
      );
    }

    loadUserPreferences() {
      const saved = localStorage.getItem("searchInterface_preferences");
      if (saved) {
        const preferences = JSON.parse(saved);
        this.currentMode = preferences.defaultMode || "builder";
        $("#enable-preview").prop(
          "checked",
          preferences.enablePreview !== false
        );
        $("#auto-save-history").prop(
          "checked",
          preferences.autoSaveHistory !== false
        );
      }
    }

    saveQueryHistory() {
      localStorage.setItem(
        "searchInterface_history",
        JSON.stringify(this.queryHistory)
      );
    }

    loadQueryHistory() {
      const saved = localStorage.getItem("searchInterface_history");
      if (saved) {
        this.queryHistory = JSON.parse(saved);
      }
    }

    saveBookmarks() {
      localStorage.setItem(
        "searchInterface_bookmarks",
        JSON.stringify(this.bookmarks)
      );
    }

    loadBookmarks() {
      const saved = localStorage.getItem("searchInterface_bookmarks");
      if (saved) {
        this.bookmarks = JSON.parse(saved);
      }
    }

    /**
     * Destroy the search interface
     */
    destroy() {
      if (this.queryBuilder) {
        this.queryBuilder.destroy();
      }

      if (this.syntaxHighlighter) {
        this.syntaxHighlighter.destroy();
      }

      $(document).off("keydown", this.handleKeyboardShortcuts);
      this.$wrapper.off();
      this.$wrapper.remove();
    }
  }

  return SearchInterface;
});
