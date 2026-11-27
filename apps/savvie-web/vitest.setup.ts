import "@testing-library/jest-dom/vitest";

const canUseLocalStorage =
	typeof globalThis.localStorage?.getItem === "function";

if (!canUseLocalStorage) {
	const store = new Map<string, string>();
	globalThis.localStorage = {
		getItem: (key) => store.get(key) ?? null,
		setItem: (key, value) => {
			store.set(key, value);
		},
		removeItem: (key) => {
			store.delete(key);
		},
		clear: () => {
			store.clear();
		},
		key: (index) => [...store.keys()][index] ?? null,
		get length() {
			return store.size;
		},
	};
}