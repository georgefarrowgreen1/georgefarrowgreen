// swift-tools-version:5.10
import PackageDescription

let package = Package(
  name: "Astra",
  platforms: [.macOS(.v14)],
  dependencies: [.package(url: "https://github.com/sparkle-project/Sparkle", exact: "2.7.1")],
  targets: [
    .executableTarget(name: "Astra", dependencies: [.product(name: "Sparkle", package: "Sparkle")])
  ]
)
