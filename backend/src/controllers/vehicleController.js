import { query } from '../config/db.js';
import { byUser, record } from '../services/activityService.js';
import { removeImage, sendImage, storeImage } from '../services/imageService.js';
import * as vehicles from '../services/vehicleService.js';
import { one } from '../config/db.js';

const own = (req) => ({ userId: req.user.id, actor: byUser(req) });

export async function list(req, res) {
  res.json({ items: await query(`SELECT ${vehicles.VEHICLE_SELECT} FROM ${vehicles.VEHICLE_FROM} WHERE v.user_id = ? AND v.deleted_at IS NULL ORDER BY v.id DESC`, [req.user.id]) });
}
export const detail = async (req, res) => res.json({ vehicle: await vehicles.getVehicle(req.valid.params.id, req.user.id) });
export const create = async (req, res) => res.status(201).json({ vehicle: await vehicles.addVehicle(req.user.id, req.valid.body, byUser(req)) });
export const update = async (req, res) => res.json({ vehicle: await vehicles.editVehicle(req.valid.params.id, req.valid.body, own(req)) });
export const activate = async (req, res) => res.json({ vehicle: await vehicles.setVehicleStatus(req.valid.params.id, 'active', own(req)) });
export const deactivate = async (req, res) => res.json({ vehicle: await vehicles.setVehicleStatus(req.valid.params.id, 'inactive', own(req)) });
export async function remove(req, res) {
  await vehicles.deleteVehicle(req.valid.params.id, req.user.id, byUser(req));
  res.status(204).end();
}

const imageOf = (req) => one('SELECT image_file FROM vehicles WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [req.valid.params.id, req.user.id]);
export async function setImage(req, res) {
  await vehicles.getVehicle(req.valid.params.id, req.user.id);
  const previous = await imageOf(req);
  const name = await storeImage(req.file);
  await query('UPDATE vehicles SET image_file = ? WHERE id = ? AND user_id = ?', [name, req.valid.params.id, req.user.id]);
  await removeImage(previous?.image_file);
  await record({ ...byUser(req), action: 'vehicle.image_updated', entityType: 'vehicle', entityId: req.valid.params.id });
  res.json({ vehicle: await vehicles.getVehicle(req.valid.params.id, req.user.id) });
}
export const getImage = async (req, res) => sendImage(res, (await imageOf(req))?.image_file);
export async function deleteImage(req, res) {
  await vehicles.getVehicle(req.valid.params.id, req.user.id);
  const previous = await imageOf(req);
  await query('UPDATE vehicles SET image_file = NULL WHERE id = ? AND user_id = ?', [req.valid.params.id, req.user.id]);
  await removeImage(previous?.image_file);
  res.status(204).end();
}
