/**
 * Fixed-capacity, zero-GC generic object pool using dense swap-back active tracking.
 * - Pre-allocates all instances at startup.
 * - O(1) acquire() and O(1) idempotent release().
 * - Exposes a dense readonly `active` array safe for reverse iteration without iterator allocations.
 */
export interface ObjectPoolConfig<T> {
  capacity: number;
  factory: (index: number) => T;
  onAcquire?: (item: T) => void;
  onRelease?: (item: T) => void;
  reclaimOldestWhenFull?: boolean;
}

export class ObjectPool<T extends object> {
  public readonly capacity: number;
  private readonly allItems: T[];
  private readonly freeStack: T[];
  private readonly activeList: T[] = [];
  private readonly activeIndexMap = new Map<T, number>();

  private readonly onAcquire?: (item: T) => void;
  private readonly onRelease?: (item: T) => void;
  private readonly reclaimOldestWhenFull: boolean;

  constructor(config: ObjectPoolConfig<T>) {
    this.capacity = Math.max(1, Math.floor(config.capacity));
    this.onAcquire = config.onAcquire;
    this.onRelease = config.onRelease;
    this.reclaimOldestWhenFull = Boolean(config.reclaimOldestWhenFull);

    this.allItems = new Array<T>(this.capacity);
    this.freeStack = new Array<T>(this.capacity);

    for (let i = 0; i < this.capacity; i += 1) {
      const item = config.factory(i);
      this.allItems[i] = item;
      // Push in reverse so index 0 pops first
      this.freeStack[this.capacity - 1 - i] = item;
      this.onRelease?.(item);
    }
  }

  public get active(): readonly T[] {
    return this.activeList;
  }

  public get activeCount(): number {
    return this.activeList.length;
  }

  public get freeCount(): number {
    return this.freeStack.length;
  }

  public get all(): readonly T[] {
    return this.allItems;
  }

  public acquire(): T | null {
    let item = this.freeStack.pop();
    if (!item) {
      if (this.reclaimOldestWhenFull && this.activeList.length > 0) {
        const oldest = this.activeList[0]!;
        this.release(oldest);
        item = this.freeStack.pop();
      }
      if (!item) {
        return null;
      }
    }

    const slot = this.activeList.length;
    this.activeList.push(item);
    this.activeIndexMap.set(item, slot);
    this.onAcquire?.(item);
    return item;
  }

  public release(item: T): boolean {
    const idx = this.activeIndexMap.get(item);
    if (idx === undefined) {
      return false;
    }

    const lastIdx = this.activeList.length - 1;
    if (idx !== lastIdx) {
      const tail = this.activeList[lastIdx]!;
      this.activeList[idx] = tail;
      this.activeIndexMap.set(tail, idx);
    }

    this.activeList.pop();
    this.activeIndexMap.delete(item);
    this.onRelease?.(item);
    this.freeStack.push(item);
    return true;
  }

  public releaseAll(): void {
    for (let i = this.activeList.length - 1; i >= 0; i -= 1) {
      const item = this.activeList[i]!;
      this.onRelease?.(item);
      this.freeStack.push(item);
    }
    this.activeList.length = 0;
    this.activeIndexMap.clear();
  }
}
