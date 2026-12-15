/**
 * Storage Service
 * 
 * Handles all client-side storage operations (localStorage, sessionStorage).
 * Provides a unified interface for state persistence.
 */

export type StorageType = 'local' | 'session';

export class StorageService {
  private static getStore(type: StorageType) {
    return type === 'session' ? sessionStorage : localStorage;
  }

  /**
   * Get item from storage
   */
  static getItem<T>(key: string, type: StorageType = 'local', defaultValue?: T): T | null {
    try {
      const store = this.getStore(type);
      const item = store.getItem(key);
      
      if (!item) return defaultValue ?? null;
      return JSON.parse(item) as T;
    } catch (error) {
      console.error(`Failed to get item "${key}" from ${type} storage:`, error);
      return defaultValue ?? null;
    }
  }

  /**
   * Set item in storage
   */
  static setItem<T>(key: string, value: T, type: StorageType = 'local'): boolean {
    try {
      const store = this.getStore(type);
      store.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`Failed to set item "${key}" in ${type} storage:`, error);
      return false;
    }
  }

  /**
   * Remove item from storage
   */
  static removeItem(key: string, type: StorageType = 'local'): boolean {
    try {
      const store = this.getStore(type);
      store.removeItem(key);
      return true;
    } catch (error) {
      console.error(`Failed to remove item "${key}" from ${type} storage:`, error);
      return false;
    }
  }

  /**
   * Clear all items from storage
   */
  static clear(type: StorageType = 'local'): boolean {
    try {
      const store = this.getStore(type);
      store.clear();
      return true;
    } catch (error) {
      console.error(`Failed to clear ${type} storage:`, error);
      return false;
    }
  }

  /**
   * Get all keys from storage
   */
  static keys(type: StorageType = 'local'): string[] {
    try {
      const store = this.getStore(type);
      return Object.keys(store);
    } catch (error) {
      console.error(`Failed to get keys from ${type} storage:`, error);
      return [];
    }
  }

  /**
   * Get storage size
   */
  static getSize(type: StorageType = 'local'): number {
    try {
      const store = this.getStore(type);
      let size = 0;
      for (const key of Object.keys(store)) {
        const item = store.getItem(key);
        if (item) size += item.length + key.length;
      }
      return size;
    } catch (error) {
      console.error(`Failed to get ${type} storage size:`, error);
      return 0;
    }
  }

  /**
   * Check if key exists
   */
  static hasKey(key: string, type: StorageType = 'local'): boolean {
    try {
      const store = this.getStore(type);
      return store.getItem(key) !== null;
    } catch (error) {
      console.error(`Failed to check key "${key}" in ${type} storage:`, error);
      return false;
    }
  }
}
