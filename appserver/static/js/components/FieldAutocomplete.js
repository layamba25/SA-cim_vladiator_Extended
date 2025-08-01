/**
 * Advanced Field Autocomplete Component
 * Provides intelligent field suggestions with real-time search and filtering
 */

define(["jquery", "underscore", "splunkjs/mvc"], function ($, _, mvc) {
  "use strict";

  class FieldAutocomplete {
    constructor(options = {}) {
      this.options = {
        containerId: options.containerId || "field-autocomplete",
        placeholder: options.placeholder || "Start typing to search fields...",
        maxSuggestions: options.maxSuggestions || 10,
        minCharacters: options.minCharacters || 1,
        highlightMatches: options.highlightMatches !== false,
        showFieldTypes: options.showFieldTypes !== false,
        showDescriptions: options.showDescriptions !== false,
        debounceDelay: options.debounceDelay || 300,
        onSelect: options.onSelect || null,
        onSearch: options.onSearch || null,
      };

      this.fields = [];
      this.filteredFields = [];
      this.currentIndex = -1;
      this.isOpen = false;
      this.searchTimeout = null;

      this.initialize();
    }

    /**
     * Initialize the autocomplete component
     */
    initialize() {
      this.createHTML();
      this.bindEvents();
      console.log("FieldAutocomplete initialized");
    }

    /**
     * Create the HTML structure for the autocomplete
     */
    createHTML() {
      const container = $(`#${this.options.containerId}`);
      if (container.length === 0) {
        console.error(`Container #${this.options.containerId} not found`);
        return;
      }

      const html = `
                <div class="field-autocomplete-wrapper">
                    <div class="field-autocomplete-input-wrapper">
                        <input type="text" 
                               class="field-autocomplete-input" 
                               placeholder="${this.options.placeholder}"
                               autocomplete="off"
                               role="combobox"
                               aria-expanded="false"
                               aria-haspopup="listbox" />
                        <div class="field-autocomplete-icon">
                            <i class="icon-search"></i>
                        </div>
                    </div>
                    <div class="field-autocomplete-dropdown" 
                         role="listbox" 
                         style="display: none;">
                        <div class="field-autocomplete-loading" style="display: none;">
                            <div class="loading-spinner"></div>
                            <span>Loading fields...</span>
                        </div>
                        <div class="field-autocomplete-no-results" style="display: none;">
                            No fields found
                        </div>
                        <ul class="field-autocomplete-list"></ul>
                    </div>
                </div>
            `;

      container.html(html);

      // Cache DOM elements
      this.$wrapper = container.find(".field-autocomplete-wrapper");
      this.$input = container.find(".field-autocomplete-input");
      this.$dropdown = container.find(".field-autocomplete-dropdown");
      this.$list = container.find(".field-autocomplete-list");
      this.$loading = container.find(".field-autocomplete-loading");
      this.$noResults = container.find(".field-autocomplete-no-results");
    }

    /**
     * Bind event handlers
     */
    bindEvents() {
      // Input events
      this.$input.on("input", this.onInput.bind(this));
      this.$input.on("focus", this.onFocus.bind(this));
      this.$input.on("blur", this.onBlur.bind(this));
      this.$input.on("keydown", this.onKeyDown.bind(this));

      // List events
      this.$list.on(
        "click",
        ".field-autocomplete-item",
        this.onItemClick.bind(this)
      );
      this.$list.on(
        "mouseenter",
        ".field-autocomplete-item",
        this.onItemMouseEnter.bind(this)
      );

      // Document events for closing dropdown
      $(document).on("click", this.onDocumentClick.bind(this));
    }

    /**
     * Load fields for autocomplete
     */
    loadFields(fields) {
      this.fields = fields.map((field) => ({
        name: field.name,
        displayName: field.displayName || field.name,
        type: field.type || "string",
        description: field.description || "",
        required: field.required || false,
        recommended: field.recommended || false,
        owner: field.owner || "",
        searchText: `${field.name} ${field.displayName || ""} ${
          field.description || ""
        }`.toLowerCase(),
      }));

      console.log(`Loaded ${this.fields.length} fields for autocomplete`);
    }

    /**
     * Handle input changes
     */
    onInput(event) {
      const value = event.target.value;

      // Clear existing timeout
      if (this.searchTimeout) {
        clearTimeout(this.searchTimeout);
      }

      // Debounce the search
      this.searchTimeout = setTimeout(() => {
        this.search(value);
      }, this.options.debounceDelay);
    }

    /**
     * Handle input focus
     */
    onFocus(event) {
      const value = event.target.value;
      if (value.length >= this.options.minCharacters) {
        this.search(value);
      } else if (this.fields.length > 0) {
        // Show all fields if no search term
        this.showAllFields();
      }
    }

    /**
     * Handle input blur
     */
    onBlur(event) {
      // Delay hiding to allow for item clicks
      setTimeout(() => {
        this.hide();
      }, 150);
    }

    /**
     * Handle keyboard navigation
     */
    onKeyDown(event) {
      if (!this.isOpen) return;

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          this.navigateDown();
          break;
        case "ArrowUp":
          event.preventDefault();
          this.navigateUp();
          break;
        case "Enter":
          event.preventDefault();
          this.selectCurrentItem();
          break;
        case "Escape":
          event.preventDefault();
          this.hide();
          this.$input.blur();
          break;
        case "Tab":
          if (this.currentIndex >= 0) {
            event.preventDefault();
            this.selectCurrentItem();
          }
          break;
      }
    }

    /**
     * Handle item clicks
     */
    onItemClick(event) {
      const $item = $(event.currentTarget);
      const fieldName = $item.data("field-name");
      this.selectField(fieldName);
    }

    /**
     * Handle item mouse enter
     */
    onItemMouseEnter(event) {
      const $item = $(event.currentTarget);
      this.setActiveItem($item.index());
    }

    /**
     * Handle document clicks for closing dropdown
     */
    onDocumentClick(event) {
      if (!this.$wrapper.find(event.target).length) {
        this.hide();
      }
    }

    /**
     * Search fields based on input value
     */
    search(value) {
      if (value.length < this.options.minCharacters) {
        this.hide();
        return;
      }

      // Trigger custom search event
      if (this.options.onSearch) {
        this.options.onSearch(value);
      }

      this.showLoading();

      // Filter fields based on search term
      const searchTerm = value.toLowerCase();
      this.filteredFields = this.fields.filter((field) => {
        return (
          field.searchText.includes(searchTerm) ||
          field.name.toLowerCase().includes(searchTerm) ||
          (field.displayName &&
            field.displayName.toLowerCase().includes(searchTerm))
        );
      });

      // Sort by relevance
      this.filteredFields.sort((a, b) => {
        // Exact matches first
        if (a.name.toLowerCase() === searchTerm) return -1;
        if (b.name.toLowerCase() === searchTerm) return 1;

        // Name starts with search term
        const aNameStarts = a.name.toLowerCase().startsWith(searchTerm);
        const bNameStarts = b.name.toLowerCase().startsWith(searchTerm);
        if (aNameStarts && !bNameStarts) return -1;
        if (bNameStarts && !aNameStarts) return 1;

        // Required/recommended fields
        if (a.required && !b.required) return -1;
        if (b.required && !a.required) return 1;
        if (a.recommended && !b.recommended) return -1;
        if (b.recommended && !a.recommended) return 1;

        // Alphabetical
        return a.name.localeCompare(b.name);
      });

      // Limit results
      this.filteredFields = this.filteredFields.slice(
        0,
        this.options.maxSuggestions
      );

      this.render();
    }

    /**
     * Show all fields (when focused without search term)
     */
    showAllFields() {
      this.filteredFields = this.fields
        .slice(0, this.options.maxSuggestions)
        .sort((a, b) => {
          // Required fields first
          if (a.required && !b.required) return -1;
          if (b.required && !a.required) return 1;
          // Recommended fields second
          if (a.recommended && !b.recommended) return -1;
          if (b.recommended && !a.recommended) return 1;
          // Alphabetical
          return a.name.localeCompare(b.name);
        });

      this.render();
    }

    /**
     * Render the filtered results
     */
    render() {
      this.hideLoading();

      if (this.filteredFields.length === 0) {
        this.showNoResults();
        return;
      }

      this.hideNoResults();

      const searchTerm = this.$input.val().toLowerCase();
      let html = "";

      this.filteredFields.forEach((field, index) => {
        const isActive = index === this.currentIndex;
        const fieldName = this.options.highlightMatches
          ? this.highlightMatch(field.name, searchTerm)
          : field.name;
        const displayName =
          field.displayName !== field.name
            ? this.options.highlightMatches
              ? this.highlightMatch(field.displayName, searchTerm)
              : field.displayName
            : "";

        html += `
                    <li class="field-autocomplete-item ${
                      isActive ? "active" : ""
                    }" 
                        data-field-name="${field.name}"
                        role="option"
                        aria-selected="${isActive}">
                        <div class="field-item-content">
                            <div class="field-item-header">
                                <span class="field-name">${fieldName}</span>
                                ${
                                  this.options.showFieldTypes
                                    ? `<span class="field-type field-type-${field.type}">${field.type}</span>`
                                    : ""
                                }
                                ${
                                  field.required
                                    ? '<span class="field-badge field-required">Required</span>'
                                    : ""
                                }
                                ${
                                  field.recommended
                                    ? '<span class="field-badge field-recommended">Recommended</span>'
                                    : ""
                                }
                            </div>
                            ${
                              displayName
                                ? `<div class="field-display-name">${displayName}</div>`
                                : ""
                            }
                            ${
                              this.options.showDescriptions && field.description
                                ? `<div class="field-description">${field.description}</div>`
                                : ""
                            }
                        </div>
                    </li>
                `;
      });

      this.$list.html(html);
      this.show();
    }

    /**
     * Highlight matching text
     */
    highlightMatch(text, searchTerm) {
      if (!searchTerm || !text) return text;

      const regex = new RegExp(`(${this.escapeRegex(searchTerm)})`, "gi");
      return text.replace(regex, "<mark>$1</mark>");
    }

    /**
     * Escape regex special characters
     */
    escapeRegex(string) {
      return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    /**
     * Navigate down in the list
     */
    navigateDown() {
      if (this.currentIndex < this.filteredFields.length - 1) {
        this.setActiveItem(this.currentIndex + 1);
      }
    }

    /**
     * Navigate up in the list
     */
    navigateUp() {
      if (this.currentIndex > 0) {
        this.setActiveItem(this.currentIndex - 1);
      }
    }

    /**
     * Set active item by index
     */
    setActiveItem(index) {
      this.currentIndex = index;
      this.$list.find(".field-autocomplete-item").removeClass("active");

      if (index >= 0 && index < this.filteredFields.length) {
        const $item = this.$list.find(".field-autocomplete-item").eq(index);
        $item.addClass("active");

        // Scroll into view if needed
        const itemTop = $item.position().top;
        const itemHeight = $item.outerHeight();
        const dropdownHeight = this.$dropdown.height();
        const scrollTop = this.$dropdown.scrollTop();

        if (itemTop < 0) {
          this.$dropdown.scrollTop(scrollTop + itemTop);
        } else if (itemTop + itemHeight > dropdownHeight) {
          this.$dropdown.scrollTop(
            scrollTop + itemTop + itemHeight - dropdownHeight
          );
        }
      }
    }

    /**
     * Select the current active item
     */
    selectCurrentItem() {
      if (
        this.currentIndex >= 0 &&
        this.currentIndex < this.filteredFields.length
      ) {
        const field = this.filteredFields[this.currentIndex];
        this.selectField(field.name);
      }
    }

    /**
     * Select a field by name
     */
    selectField(fieldName) {
      const field = this.fields.find((f) => f.name === fieldName);
      if (field) {
        this.$input.val(field.name);
        this.hide();

        if (this.options.onSelect) {
          this.options.onSelect(field);
        }
      }
    }

    /**
     * Show the dropdown
     */
    show() {
      this.isOpen = true;
      this.$dropdown.show();
      this.$input.attr("aria-expanded", "true");
    }

    /**
     * Hide the dropdown
     */
    hide() {
      this.isOpen = false;
      this.currentIndex = -1;
      this.$dropdown.hide();
      this.$input.attr("aria-expanded", "false");
    }

    /**
     * Show loading state
     */
    showLoading() {
      this.$loading.show();
      this.$noResults.hide();
      this.$list.hide();
      this.show();
    }

    /**
     * Hide loading state
     */
    hideLoading() {
      this.$loading.hide();
      this.$list.show();
    }

    /**
     * Show no results state
     */
    showNoResults() {
      this.$noResults.show();
      this.$list.hide();
      this.show();
    }

    /**
     * Hide no results state
     */
    hideNoResults() {
      this.$noResults.hide();
    }

    /**
     * Clear the input and hide dropdown
     */
    clear() {
      this.$input.val("");
      this.hide();
    }

    /**
     * Get the current input value
     */
    getValue() {
      return this.$input.val();
    }

    /**
     * Set the input value
     */
    setValue(value) {
      this.$input.val(value);
    }

    /**
     * Destroy the autocomplete instance
     */
    destroy() {
      if (this.searchTimeout) {
        clearTimeout(this.searchTimeout);
      }

      this.$input.off();
      this.$list.off();
      $(document).off("click", this.onDocumentClick);
      this.$wrapper.remove();
    }
  }

  return FieldAutocomplete;
});
