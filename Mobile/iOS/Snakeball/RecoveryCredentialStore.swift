import Foundation
import Security

/// Opaque account-recovery credential. It survives an app reinstall in Keychain, is not
/// synchronized through iCloud Keychain, and contains no IDFV or other device identifier.
final class RecoveryCredentialStore {
    static let shared = RecoveryCredentialStore()

    private let service = "studio.hodgepodge.snakeball.account-recovery.v2"
    private let account = "primary"
    private let lock = NSLock()

    private init() {}

    func getOrCreate() throws -> String {
        lock.lock()
        defer { lock.unlock() }

        switch read() {
        case .success(let credential):
            return credential
        case .failure(let status) where status == errSecItemNotFound:
            break
        case .failure(let status):
            throw StoreError.keychain(status)
        }

        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw StoreError.randomGeneration
        }
        let candidate = Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")

        let attributes: [CFString: Any] = [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: account,
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlock,
            kSecValueData: Data(candidate.utf8),
        ]
        let status = SecItemAdd(attributes as CFDictionary, nil)
        if status == errSecSuccess { return candidate }
        if status == errSecDuplicateItem {
            if case .success(let winner) = read() { return winner }
        }
        throw StoreError.keychain(status)
    }

    private func read() -> ReadResult {
        let query: [CFString: Any] = [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: account,
            kSecReturnData: true,
            kSecMatchLimit: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess else { return .failure(status) }
        guard let data = item as? Data,
              let value = String(data: data, encoding: .utf8),
              value.count == 43 else {
            return .failure(errSecDecode)
        }
        return .success(value)
    }

    enum StoreError: Error {
        case randomGeneration
        case keychain(OSStatus)
    }

    private enum ReadResult {
        case success(String)
        case failure(OSStatus)
    }
}
