
export class VideoDB {
    constructor() {
        this.dbName = 'BOVISCAN_DB';
        this.storeName = 'videos';
        this.protocolStoreName = 'protocols';
        this.db = null;
    }

    async open() {
        if (this.db) return this.db;

        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 3);

            request.onerror = (event) => {
                console.error("IndexedDB error:", event.target.error);
                reject("Could not open database");
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName, { keyPath: 'name' });
                }
                if (!db.objectStoreNames.contains(this.protocolStoreName)) {
                    // Use autoIncrement ID for protocols
                    db.createObjectStore(this.protocolStoreName, { keyPath: 'id', autoIncrement: true });
                }
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve(this.db);
            };
        });
    }

    async saveVideo(name, blob) {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);

            // Initial save: no result yet
            const request = store.put({ name: name, blob: blob, timestamp: Date.now(), result: null });

            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async saveResult(name, result) {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);
            const getRequest = store.get(name);

            getRequest.onsuccess = () => {
                const data = getRequest.result;
                if (data) {
                    data.result = result;
                    const updateRequest = store.put(data);
                    updateRequest.onsuccess = () => resolve();
                    updateRequest.onerror = (e) => reject(e.target.error);
                } else {
                    reject("Video not found");
                }
            };
            getRequest.onerror = (e) => reject(e.target.error);
        });
    }

    async getVideoData(name) {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readonly');
            const store = transaction.objectStore(this.storeName);
            const request = store.get(name);

            request.onsuccess = () => {
                if (request.result) {
                    resolve(request.result); // Returns full object { name, blob, result }
                } else {
                    resolve(null);
                }
            };
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async getVideo(name) {
        const data = await this.getVideoData(name);
        return data ? data.blob : null;
    }

    // Protocol Methods

    async saveProtocol(protocol) {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.protocolStoreName], 'readwrite');
            const store = transaction.objectStore(this.protocolStoreName);
            // protocol object: { name, content, type (text/pdf), filename, timestamp }
            const request = store.put({ ...protocol, timestamp: Date.now() });

            request.onsuccess = (e) => resolve(e.target.result); // Returns key
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async getProtocols() {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.protocolStoreName], 'readonly');
            const store = transaction.objectStore(this.protocolStoreName);
            const request = store.getAll();

            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async deleteProtocol(id) {
        await this.open();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.protocolStoreName], 'readwrite');
            const store = transaction.objectStore(this.protocolStoreName);
            const request = store.delete(id);

            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e.target.error);
        });
    }
}
