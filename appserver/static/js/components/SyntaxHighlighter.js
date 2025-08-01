/**
 * SPL Syntax Highlighter Component
 * Provides real-time syntax highlighting for Splunk Search Processing Language (SPL)
 */

define(["jquery", "underscore"], function ($, _) {
  "use strict";

  class SyntaxHighlighter {
    constructor(options = {}) {
      this.options = {
        containerId: options.containerId || "syntax-highlighter",
        enableLineNumbers: options.enableLineNumbers !== false,
        enableErrorHighlighting: options.enableErrorHighlighting !== false,
        enableAutoComplete: options.enableAutoComplete !== false,
        theme: options.theme || "default",
        readOnly: options.readOnly || false,
        debounceDelay: options.debounceDelay || 300,
      };

      this.currentQuery = "";
      this.highlightTimeout = null;
      this.errorPositions = [];
      this.suggestions = [];

      // SPL Keywords and Commands
      this.splKeywords = {
        commands: [
          "search",
          "where",
          "eval",
          "stats",
          "table",
          "fields",
          "sort",
          "head",
          "tail",
          "dedup",
          "rename",
          "rex",
          "replace",
          "lookup",
          "inputlookup",
          "outputlookup",
          "join",
          "append",
          "union",
          "foreach",
          "map",
          "return",
          "format",
          "timechart",
          "chart",
          "bucket",
          "bin",
          "fillnull",
          "filldown",
          "streamstats",
          "eventstats",
          "delta",
          "accum",
          "autoregress",
          "convert",
          "coalesce",
          "case",
          "if",
          "validate",
          "makemv",
          "mvexpand",
          "transaction",
          "cluster",
          "associate",
          "correlate",
          "contingency",
          "datamodel",
          "pivot",
          "from",
          "savedsearch",
          "loadjob",
          "rest",
          "dbinspect",
          "metadata",
          "typelearner",
          "analyzefields",
          "anomalousvalue",
        ],
        functions: [
          "abs",
          "case",
          "ceil",
          "coalesce",
          "exact",
          "exp",
          "floor",
          "if",
          "isnull",
          "isnotnull",
          "len",
          "log",
          "lower",
          "ltrim",
          "match",
          "max",
          "min",
          "mvcount",
          "mvindex",
          "mvjoin",
          "mvzip",
          "now",
          "null",
          "nullif",
          "pi",
          "pow",
          "random",
          "relative_time",
          "replace",
          "round",
          "rtrim",
          "split",
          "sqrt",
          "strftime",
          "strptime",
          "substr",
          "time",
          "tonumber",
          "tostring",
          "trim",
          "typeof",
          "upper",
          "urldecode",
          "validate",
          "avg",
          "count",
          "dc",
          "earliest",
          "estdc",
          "first",
          "last",
          "latest",
          "list",
          "median",
          "mode",
          "perc",
          "range",
          "stdev",
          "stdevp",
          "sum",
          "sumsq",
          "values",
          "var",
          "varp",
        ],
        operators: [
          "=",
          "!=",
          "<",
          ">",
          "<=",
          ">=",
          "AND",
          "OR",
          "NOT",
          "IN",
          "LIKE",
        ],
        keywords: [
          "by",
          "as",
          "over",
          "span",
          "where",
          "eval",
          "index",
          "source",
          "sourcetype",
          "host",
        ],
      };

      this.initialize();
    }

    /**
     * Initialize the syntax highlighter
     */
    initialize() {
      this.createHTML();
      this.bindEvents();
      console.log("SyntaxHighlighter initialized");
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
                <div class="syntax-highlighter-wrapper ${this.options.theme}">
                    <div class="syntax-highlighter-header">
                        <div class="syntax-info">
                            <span class="syntax-language">SPL</span>
                            <span class="syntax-line-count">Line: 1</span>
                            <span class="syntax-char-count">Chars: 0</span>
                        </div>
                        <div class="syntax-actions">
                            <button type="button" class="syntax-btn" id="format-spl" title="Format SPL">
                                <i class="icon-format"></i>
                            </button>
                            <button type="button" class="syntax-btn" id="validate-spl" title="Validate Syntax">
                                <i class="icon-check-circle"></i>
                            </button>
                            <button type="button" class="syntax-btn" id="copy-spl" title="Copy to Clipboard">
                                <i class="icon-copy"></i>
                            </button>
                        </div>
                    </div>
                    
                    <div class="syntax-editor-container">
                        ${
                          this.options.enableLineNumbers
                            ? '<div class="line-numbers" id="line-numbers"></div>'
                            : ""
                        }
                        
                        <div class="syntax-editor-wrapper">
                            <!-- Hidden textarea for actual input -->
                            <textarea id="syntax-input" class="syntax-input" 
                                      placeholder="Enter your SPL query here..."
                                      ${
                                        this.options.readOnly ? "readonly" : ""
                                      }></textarea>
                            
                            <!-- Highlighted overlay -->
                            <div id="syntax-overlay" class="syntax-overlay"></div>
                            
                            <!-- Error indicators -->
                            <div id="syntax-errors" class="syntax-errors"></div>
                            
                            <!-- Autocomplete suggestions -->
                            ${
                              this.options.enableAutoComplete
                                ? '<div id="syntax-suggestions" class="syntax-suggestions" style="display: none;"></div>'
                                : ""
                            }
                        </div>
                    </div>
                    
                    <div class="syntax-status-bar">
                        <div class="syntax-status-left">
                            <span id="syntax-status-message" class="syntax-status-message">Ready</span>
                        </div>
                        <div class="syntax-status-right">
                            <span id="cursor-position" class="cursor-position">1:1</span>
                            <span id="selection-info" class="selection-info" style="display: none;"></span>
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
      this.$wrapper = $(".syntax-highlighter-wrapper");
      this.$input = $("#syntax-input");
      this.$overlay = $("#syntax-overlay");
      this.$lineNumbers = $("#line-numbers");
      this.$errors = $("#syntax-errors");
      this.$suggestions = $("#syntax-suggestions");
      this.$statusMessage = $("#syntax-status-message");
      this.$cursorPosition = $("#cursor-position");
      this.$selectionInfo = $("#selection-info");
      this.$lineCount = $(".syntax-line-count");
      this.$charCount = $(".syntax-char-count");
    }

    /**
     * Bind event handlers
     */
    bindEvents() {
      // Input events
      this.$input.on("input", this.onInputChange.bind(this));
      this.$input.on("keyup", this.onKeyUp.bind(this));
      this.$input.on("keydown", this.onKeyDown.bind(this));
      this.$input.on("click", this.updateCursorPosition.bind(this));
      this.$input.on("select", this.onTextSelection.bind(this));
      this.$input.on("scroll", this.syncScroll.bind(this));
      this.$input.on("focus", this.onFocus.bind(this));
      this.$input.on("blur", this.onBlur.bind(this));

      // Action buttons
      $("#format-spl").on("click", this.formatSPL.bind(this));
      $("#validate-spl").on("click", this.validateSyntax.bind(this));
      $("#copy-spl").on("click", this.copyToClipboard.bind(this));

      // Suggestion selection
      if (this.options.enableAutoComplete) {
        $(document).on(
          "click",
          ".syntax-suggestion-item",
          this.selectSuggestion.bind(this)
        );
      }

      // Window resize
      $(window).on("resize", this.updateLayout.bind(this));
    }

    /**
     * Handle input changes
     */
    onInputChange(event) {
      const query = this.$input.val();
      this.currentQuery = query;

      this.updateStats();
      this.updateCursorPosition();

      // Debounced highlighting
      if (this.highlightTimeout) {
        clearTimeout(this.highlightTimeout);
      }

      this.highlightTimeout = setTimeout(() => {
        this.highlightSyntax(query);
        this.updateLineNumbers();

        if (this.options.enableErrorHighlighting) {
          this.checkSyntaxErrors(query);
        }

        if (this.options.enableAutoComplete) {
          this.updateSuggestions();
        }
      }, this.options.debounceDelay);
    }

    /**
     * Handle key up events
     */
    onKeyUp(event) {
      this.updateCursorPosition();

      if (this.options.enableAutoComplete) {
        // Show suggestions for certain keys
        if (
          event.key === " " ||
          event.key === "|" ||
          /[a-zA-Z]/.test(event.key)
        ) {
          this.updateSuggestions();
        }
      }
    }

    /**
     * Handle key down events for shortcuts and autocomplete
     */
    onKeyDown(event) {
      // Handle autocomplete navigation
      if (this.options.enableAutoComplete && this.$suggestions.is(":visible")) {
        const $active = this.$suggestions.find(".suggestion-active");

        if (event.key === "ArrowDown") {
          event.preventDefault();
          const $next = $active.next(".syntax-suggestion-item");
          if ($next.length) {
            $active.removeClass("suggestion-active");
            $next.addClass("suggestion-active");
          }
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          const $prev = $active.prev(".syntax-suggestion-item");
          if ($prev.length) {
            $active.removeClass("suggestion-active");
            $prev.addClass("suggestion-active");
          }
        } else if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          if ($active.length) {
            this.selectSuggestion({ target: $active[0] });
          }
        } else if (event.key === "Escape") {
          this.hideSuggestions();
        }
      }

      // Keyboard shortcuts
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case "Enter":
            event.preventDefault();
            this.formatSPL();
            break;
          case "s":
            event.preventDefault();
            this.validateSyntax();
            break;
          case "c":
            if (event.shiftKey) {
              event.preventDefault();
              this.copyToClipboard();
            }
            break;
        }
      }
    }

    /**
     * Handle text selection
     */
    onTextSelection(event) {
      const start = this.$input[0].selectionStart;
      const end = this.$input[0].selectionEnd;

      if (start !== end) {
        const selectedText = this.currentQuery.substring(start, end);
        this.$selectionInfo
          .text(`Selected: ${selectedText.length} chars`)
          .show();
      } else {
        this.$selectionInfo.hide();
      }
    }

    /**
     * Sync scroll between input and overlay
     */
    syncScroll() {
      const scrollTop = this.$input.scrollTop();
      const scrollLeft = this.$input.scrollLeft();

      this.$overlay.scrollTop(scrollTop);
      this.$overlay.scrollLeft(scrollLeft);

      if (this.options.enableLineNumbers) {
        this.$lineNumbers.scrollTop(scrollTop);
      }
    }

    /**
     * Handle focus events
     */
    onFocus() {
      this.$wrapper.addClass("syntax-focused");
      this.updateSuggestions();
    }

    /**
     * Handle blur events
     */
    onBlur() {
      this.$wrapper.removeClass("syntax-focused");
      // Delay hiding suggestions to allow clicking on them
      setTimeout(() => {
        this.hideSuggestions();
      }, 150);
    }

    /**
     * Highlight SPL syntax
     */
    highlightSyntax(query) {
      if (!query) {
        this.$overlay.html("");
        return;
      }

      let highlighted = this.escapeHtml(query);

      // Highlight pipe commands
      highlighted = highlighted.replace(/\|\s*(\w+)/g, (match, command) => {
        if (this.splKeywords.commands.includes(command.toLowerCase())) {
          return `| <span class="spl-command">${command}</span>`;
        }
        return match;
      });

      // Highlight functions
      this.splKeywords.functions.forEach((func) => {
        const regex = new RegExp(`\\b(${func})\\s*\\(`, "gi");
        highlighted = highlighted.replace(
          regex,
          '<span class="spl-function">$1</span>('
        );
      });

      // Highlight operators
      this.splKeywords.operators.forEach((op) => {
        const regex = new RegExp(`\\b(${op})\\b`, "gi");
        highlighted = highlighted.replace(
          regex,
          '<span class="spl-operator">$1</span>'
        );
      });

      // Highlight keywords
      this.splKeywords.keywords.forEach((keyword) => {
        const regex = new RegExp(`\\b(${keyword})\\b`, "gi");
        highlighted = highlighted.replace(
          regex,
          '<span class="spl-keyword">$1</span>'
        );
      });

      // Highlight strings
      highlighted = highlighted.replace(
        /"([^"\\]*(\\.[^"\\]*)*)"/g,
        '<span class="spl-string">"$1"</span>'
      );
      highlighted = highlighted.replace(
        /'([^'\\]*(\\.[^'\\]*)*)'/g,
        "<span class=\"spl-string\">'$1'</span>"
      );

      // Highlight numbers
      highlighted = highlighted.replace(
        /\b\d+\.?\d*\b/g,
        '<span class="spl-number">$&</span>'
      );

      // Highlight field names (basic pattern)
      highlighted = highlighted.replace(
        /\b(\w+)\s*=/g,
        '<span class="spl-field">$1</span>='
      );

      // Highlight comments
      highlighted = highlighted.replace(
        /```([^`]*)```/g,
        '<span class="spl-comment">```$1```</span>'
      );

      this.$overlay.html(highlighted);
    }

    /**
     * Check for syntax errors
     */
    checkSyntaxErrors(query) {
      this.errorPositions = [];

      // Basic syntax validation
      const errors = this.validateSPLSyntax(query);

      if (errors.length > 0) {
        this.displayErrors(errors);
        this.$statusMessage
          .text(`${errors.length} syntax error(s) found`)
          .addClass("error");
      } else {
        this.clearErrors();
        this.$statusMessage
          .text("Syntax OK")
          .removeClass("error")
          .addClass("success");
        setTimeout(() => {
          this.$statusMessage.text("Ready").removeClass("success");
        }, 2000);
      }
    }

    /**
     * Validate SPL syntax (basic validation)
     */
    validateSPLSyntax(query) {
      const errors = [];
      const lines = query.split("\n");

      lines.forEach((line, lineIndex) => {
        const trimmedLine = line.trim();
        if (!trimmedLine) return;

        // Check for unclosed quotes
        const doubleQuotes = (trimmedLine.match(/"/g) || []).length;
        const singleQuotes = (trimmedLine.match(/'/g) || []).length;

        if (doubleQuotes % 2 !== 0) {
          errors.push({
            line: lineIndex + 1,
            column: trimmedLine.lastIndexOf('"') + 1,
            message: "Unclosed double quote",
            type: "error",
          });
        }

        if (singleQuotes % 2 !== 0) {
          errors.push({
            line: lineIndex + 1,
            column: trimmedLine.lastIndexOf("'") + 1,
            message: "Unclosed single quote",
            type: "error",
          });
        }

        // Check for unmatched parentheses
        let parenCount = 0;
        for (let i = 0; i < trimmedLine.length; i++) {
          if (trimmedLine[i] === "(") parenCount++;
          if (trimmedLine[i] === ")") parenCount--;
          if (parenCount < 0) {
            errors.push({
              line: lineIndex + 1,
              column: i + 1,
              message: "Unexpected closing parenthesis",
              type: "error",
            });
            break;
          }
        }

        if (parenCount > 0) {
          errors.push({
            line: lineIndex + 1,
            column: trimmedLine.length,
            message: "Unclosed parenthesis",
            type: "error",
          });
        }
      });

      return errors;
    }

    /**
     * Display syntax errors
     */
    displayErrors(errors) {
      this.clearErrors();

      errors.forEach((error) => {
        const errorElement = $(`
                    <div class="syntax-error" style="top: ${
                      (error.line - 1) * 20
                    }px;">
                        <div class="error-icon" title="${error.message}">!</div>
                        <div class="error-tooltip">${error.message}</div>
                    </div>
                `);

        this.$errors.append(errorElement);
      });
    }

    /**
     * Clear error displays
     */
    clearErrors() {
      this.$errors.empty();
    }

    /**
     * Update autocomplete suggestions
     */
    updateSuggestions() {
      if (!this.options.enableAutoComplete) return;

      const cursorPos = this.$input[0].selectionStart;
      const query = this.currentQuery;
      const currentWord = this.getCurrentWord(query, cursorPos);

      if (currentWord.length < 2) {
        this.hideSuggestions();
        return;
      }

      const suggestions = this.getSuggestions(currentWord);

      if (suggestions.length > 0) {
        this.displaySuggestions(suggestions, currentWord);
      } else {
        this.hideSuggestions();
      }
    }

    /**
     * Get current word at cursor position
     */
    getCurrentWord(query, cursorPos) {
      const beforeCursor = query.substring(0, cursorPos);
      const afterCursor = query.substring(cursorPos);

      const wordStart = beforeCursor.search(/\S+$/);
      const wordEnd = afterCursor.search(/\s/);

      const start = wordStart === -1 ? cursorPos : wordStart;
      const end = wordEnd === -1 ? query.length : cursorPos + wordEnd;

      return query.substring(start, end);
    }

    /**
     * Get suggestions for current word
     */
    getSuggestions(word) {
      const suggestions = [];
      const wordLower = word.toLowerCase();

      // Search in commands
      this.splKeywords.commands.forEach((command) => {
        if (command.toLowerCase().startsWith(wordLower)) {
          suggestions.push({
            text: command,
            type: "command",
            description: `SPL command: ${command}`,
          });
        }
      });

      // Search in functions
      this.splKeywords.functions.forEach((func) => {
        if (func.toLowerCase().startsWith(wordLower)) {
          suggestions.push({
            text: func + "()",
            type: "function",
            description: `SPL function: ${func}`,
          });
        }
      });

      // Search in keywords
      this.splKeywords.keywords.forEach((keyword) => {
        if (keyword.toLowerCase().startsWith(wordLower)) {
          suggestions.push({
            text: keyword,
            type: "keyword",
            description: `SPL keyword: ${keyword}`,
          });
        }
      });

      return suggestions.slice(0, 10); // Limit to 10 suggestions
    }

    /**
     * Display autocomplete suggestions
     */
    displaySuggestions(suggestions, currentWord) {
      let html = "";

      suggestions.forEach((suggestion, index) => {
        const activeClass = index === 0 ? "suggestion-active" : "";
        html += `
                    <div class="syntax-suggestion-item ${activeClass}" data-text="${suggestion.text}">
                        <div class="suggestion-content">
                            <span class="suggestion-text">${suggestion.text}</span>
                            <span class="suggestion-type">${suggestion.type}</span>
                        </div>
                        <div class="suggestion-description">${suggestion.description}</div>
                    </div>
                `;
      });

      this.$suggestions.html(html).show();
      this.positionSuggestions();
    }

    /**
     * Position suggestions popup
     */
    positionSuggestions() {
      const inputOffset = this.$input.offset();
      const inputHeight = this.$input.outerHeight();

      this.$suggestions.css({
        left: inputOffset.left,
        top: inputOffset.top + inputHeight + 5,
      });
    }

    /**
     * Hide suggestions
     */
    hideSuggestions() {
      this.$suggestions.hide();
    }

    /**
     * Select a suggestion
     */
    selectSuggestion(event) {
      const text = $(event.target)
        .closest(".syntax-suggestion-item")
        .data("text");
      const cursorPos = this.$input[0].selectionStart;
      const query = this.currentQuery;
      const currentWord = this.getCurrentWord(query, cursorPos);

      // Replace current word with suggestion
      const wordStart = query.lastIndexOf(currentWord, cursorPos);
      const newQuery =
        query.substring(0, wordStart) +
        text +
        query.substring(wordStart + currentWord.length);

      this.$input.val(newQuery);
      this.currentQuery = newQuery;

      // Position cursor after inserted text
      const newCursorPos = wordStart + text.length;
      this.$input[0].setSelectionRange(newCursorPos, newCursorPos);

      this.hideSuggestions();
      this.highlightSyntax(newQuery);
      this.updateStats();
    }

    /**
     * Update line numbers
     */
    updateLineNumbers() {
      if (!this.options.enableLineNumbers) return;

      const lines = this.currentQuery.split("\n").length;
      let html = "";

      for (let i = 1; i <= lines; i++) {
        html += `<div class="line-number">${i}</div>`;
      }

      this.$lineNumbers.html(html);
    }

    /**
     * Update cursor position display
     */
    updateCursorPosition() {
      const cursorPos = this.$input[0].selectionStart;
      const lines = this.currentQuery.substring(0, cursorPos).split("\n");
      const line = lines.length;
      const column = lines[lines.length - 1].length + 1;

      this.$cursorPosition.text(`${line}:${column}`);
    }

    /**
     * Update statistics
     */
    updateStats() {
      const lines = this.currentQuery.split("\n").length;
      const chars = this.currentQuery.length;

      this.$lineCount.text(`Line: ${lines}`);
      this.$charCount.text(`Chars: ${chars}`);
    }

    /**
     * Format SPL query
     */
    formatSPL() {
      let formatted = this.currentQuery;

      // Add line breaks before pipe commands
      formatted = formatted.replace(/\s*\|\s*/g, "\n| ");

      // Clean up extra whitespace
      formatted = formatted.replace(/\s+/g, " ").trim();

      // Indent sub-commands
      const lines = formatted.split("\n");
      const indentedLines = lines.map((line, index) => {
        if (index > 0 && line.trim().startsWith("|")) {
          return "  " + line.trim();
        }
        return line.trim();
      });

      formatted = indentedLines.join("\n");

      this.$input.val(formatted);
      this.currentQuery = formatted;
      this.highlightSyntax(formatted);
      this.updateLineNumbers();
      this.updateStats();

      this.$statusMessage.text("Query formatted").addClass("success");
      setTimeout(() => {
        this.$statusMessage.text("Ready").removeClass("success");
      }, 2000);
    }

    /**
     * Validate syntax manually
     */
    validateSyntax() {
      this.checkSyntaxErrors(this.currentQuery);
    }

    /**
     * Copy query to clipboard
     */
    copyToClipboard() {
      navigator.clipboard
        .writeText(this.currentQuery)
        .then(() => {
          this.$statusMessage.text("Copied to clipboard").addClass("success");
          setTimeout(() => {
            this.$statusMessage.text("Ready").removeClass("success");
          }, 2000);
        })
        .catch(() => {
          // Fallback for older browsers
          this.$input.select();
          document.execCommand("copy");
        });
    }

    /**
     * Update layout on window resize
     */
    updateLayout() {
      if (this.options.enableAutoComplete && this.$suggestions.is(":visible")) {
        this.positionSuggestions();
      }
    }

    /**
     * Escape HTML characters
     */
    escapeHtml(text) {
      const div = document.createElement("div");
      div.textContent = text;
      return div.innerHTML;
    }

    /**
     * Set query content
     */
    setQuery(query) {
      this.$input.val(query);
      this.currentQuery = query;
      this.highlightSyntax(query);
      this.updateLineNumbers();
      this.updateStats();
      this.updateCursorPosition();
    }

    /**
     * Get current query
     */
    getQuery() {
      return this.currentQuery;
    }

    /**
     * Focus the editor
     */
    focus() {
      this.$input.focus();
    }

    /**
     * Set read-only mode
     */
    setReadOnly(readOnly) {
      this.options.readOnly = readOnly;
      this.$input.prop("readonly", readOnly);

      if (readOnly) {
        this.$wrapper.addClass("syntax-readonly");
      } else {
        this.$wrapper.removeClass("syntax-readonly");
      }
    }

    /**
     * Destroy the syntax highlighter
     */
    destroy() {
      if (this.highlightTimeout) {
        clearTimeout(this.highlightTimeout);
      }

      this.$wrapper.off();
      $(document).off("click", ".syntax-suggestion-item");
      $(window).off("resize", this.updateLayout);

      this.$wrapper.remove();
    }
  }

  return SyntaxHighlighter;
});
