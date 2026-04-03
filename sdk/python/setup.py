from setuptools import setup, find_packages

setup(
    name="privacy-shield-sdk",
    version="0.1.0",
    description="Privacy-Shield Payments — Python SDK for enterprise API",
    long_description=open("README.md").read() if __import__("os").path.exists("README.md") else "",
    author="Privacy-Shield Team",
    license="MIT",
    packages=find_packages(),
    python_requires=">=3.8",
    keywords=["stellar", "zk", "privacy", "payments", "usdc"],
    classifiers=[
        "Programming Language :: Python :: 3",
        "License :: OSI Approved :: MIT License",
    ],
)
