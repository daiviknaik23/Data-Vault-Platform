// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title DataVaultPermissions
 * @notice Smart contract for managing data access permissions on the blockchain.
 *         Each user gets their own contract instance. Permission grants and revokes
 *         are recorded as immutable on-chain events for full transparency.
 */
contract DataVaultPermissions {

    address public owner;

    struct PermissionRecord {
        string appId;
        string dataCategories;
        uint256 grantedAt;
        uint256 expiresAt;
        bool active;
        uint256 revokedAt;
    }

    uint256 public totalPermissions;
    mapping(uint256 => PermissionRecord) public permissions;

    // Events are stored permanently on the blockchain
    event PermissionGranted(
        uint256 indexed permId,
        string appId,
        string dataCategories,
        uint256 expiresAt,
        uint256 timestamp
    );

    event PermissionRevoked(
        uint256 indexed permId,
        string appId,
        uint256 timestamp
    );

    event ContractDeployed(
        address indexed ownerAddress,
        uint256 timestamp
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only the vault owner can perform this action");
        _;
    }

    constructor() {
        owner = msg.sender;
        emit ContractDeployed(msg.sender, block.timestamp);
    }

    /**
     * @notice Grant data access permission to an application
     * @param _appId The application identifier
     * @param _dataCategories Comma-separated list of allowed data categories
     * @param _expiresAt Unix timestamp when the permission expires
     * @return permId The unique permission ID
     */
    function grantPermission(
        string memory _appId,
        string memory _dataCategories,
        uint256 _expiresAt
    ) public onlyOwner returns (uint256) {
        totalPermissions++;

        permissions[totalPermissions] = PermissionRecord({
            appId: _appId,
            dataCategories: _dataCategories,
            grantedAt: block.timestamp,
            expiresAt: _expiresAt,
            active: true,
            revokedAt: 0
        });

        emit PermissionGranted(
            totalPermissions,
            _appId,
            _dataCategories,
            _expiresAt,
            block.timestamp
        );

        return totalPermissions;
    }

    /**
     * @notice Revoke a previously granted permission
     * @param _permId The permission ID to revoke
     */
    function revokePermission(uint256 _permId) public onlyOwner {
        require(_permId > 0 && _permId <= totalPermissions, "Invalid permission ID");
        require(permissions[_permId].active, "Permission already revoked");

        permissions[_permId].active = false;
        permissions[_permId].revokedAt = block.timestamp;

        emit PermissionRevoked(
            _permId,
            permissions[_permId].appId,
            block.timestamp
        );
    }

    /**
     * @notice Get full details of a permission record
     */
    function getPermission(uint256 _permId) public view returns (
        string memory appId,
        string memory dataCategories,
        uint256 grantedAt,
        uint256 expiresAt,
        bool active,
        uint256 revokedAt
    ) {
        require(_permId > 0 && _permId <= totalPermissions, "Invalid permission ID");
        PermissionRecord memory p = permissions[_permId];
        return (p.appId, p.dataCategories, p.grantedAt, p.expiresAt, p.active, p.revokedAt);
    }

    /**
     * @notice Check if a permission is currently active and not expired
     */
    function isPermissionActive(uint256 _permId) public view returns (bool) {
        if (_permId == 0 || _permId > totalPermissions) return false;
        PermissionRecord memory p = permissions[_permId];
        return p.active && block.timestamp < p.expiresAt;
    }

    /**
     * @notice Get the total number of permissions ever created
     */
    function getPermissionCount() public view returns (uint256) {
        return totalPermissions;
    }
}
