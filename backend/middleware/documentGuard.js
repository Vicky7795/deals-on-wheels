const path = require('path');
const fs = require('fs');
const Vehicle = require('../models/Vehicle');
const { authenticateUser } = require('./auth');

const documentGuard = async (req, res, next) => {
  try {
    const filename = path.basename(req.params.filename);
    const safeUploadsDir = path.resolve(__dirname, '../uploads');
    const filePath = path.join(safeUploadsDir, filename);

    const isImage = /\.(png|jpe?g|webp|svg|gif)$/i.test(filename);
    const isPdf = filename.toLowerCase().endsWith('.pdf');

    if (!filePath.startsWith(safeUploadsDir) || !fs.existsSync(filePath)) {
      if (isImage) {
        const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500" fill="none">
          <rect width="800" height="500" fill="#f8fafc"/>
          <rect x="20" y="20" width="760" height="460" rx="16" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2"/>
          <path d="M280 270h240M320 270l25-50h110l25 50M315 270a25 25 0 1050 0 25 25 0 10-50 0zm170 0a25 25 0 1050 0 25 25 0 10-50 0z" stroke="#64748b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="400" y="340" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="bold" fill="#334155" text-anchor="middle">Deals on Wheels</text>
          <text x="400" y="370" font-family="system-ui, -apple-system, sans-serif" font-size="14" fill="#94a3b8" text-anchor="middle">Vehicle Image</text>
        </svg>`;
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.status(200).send(fallbackSvg);
      }
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    const isDocInDb = await Vehicle.findOne({
      $or: [
        { rcDocument: `/uploads/${filename}` },
        { insuranceDocument: `/uploads/${filename}` },
        { pucDocument: `/uploads/${filename}` },
        { additionalDocument: `/uploads/${filename}` }
      ]
    });

    if (isPdf || isDocInDb) {
      // Execute authentication check
      return authenticateUser(req, res, async () => {
        const vehicle = isDocInDb || await Vehicle.findOne({
          $or: [
            { rcDocument: `/uploads/${filename}` },
            { insuranceDocument: `/uploads/${filename}` },
            { pucDocument: `/uploads/${filename}` },
            { additionalDocument: `/uploads/${filename}` }
          ]
        });

        const isOwner = vehicle && vehicle.sellerId.toString() === req.user._id.toString();
        const isAdmin = req.user.role === 'admin';

        if (isOwner || isAdmin) {
          return res.sendFile(filePath);
        } else {
          return res.status(403).json({
            success: false,
            message: 'Forbidden. You do not have access to view this document.'
          });
        }
      });
    }

    // Serve public images
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
};

module.exports = documentGuard;
