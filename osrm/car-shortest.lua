-- Custom OSRM Shortest-Distance Car Profile (OSRM api_version = 4)
-- Optimizes shortest road distance (meters) instead of fastest travel time.
-- Usage:
--   osrm-extract -p /opt/osrm/car-shortest.lua map.osm.pbf
--   osrm-partition map.osrm
--   osrm-customize map.osrm
--   osrm-routed --algorithm=mld map.osrm

api_version = 4

Set = require('lib/set')
Sequence = require('lib/sequence')
Handlers = require('lib/way_handlers')
Relations = require('lib/relations')
find_access_tag = require('lib/access').find_access_tag
limit = require('lib/maxspeed').limit

function setup()
  return {
    properties = {
      max_speed_for_map_matching      = 180 / 3.6,
      weight_name                     = 'distance',
      weight_precision                = 2,
      u_turn_penalty                  = 20,
      continue_straight_at_waypoint   = true,
      use_turn_restrictions           = true,
      left_hand_driving               = true, -- India drives on the left
    },

    default_mode              = mode.driving,
    default_speed             = 35,
    oneway_handling           = true,
    side_road_multiplier      = 1.0,
    turn_penalty              = 5,
    traffic_light_penalty     = 2,

    access_tag_whitelist = Set {
      'yes', 'motorcar', 'motor_vehicle', 'vehicle', 'permissive', 'designated', 'hov'
    },
    access_tag_blacklist = Set {
      'no', 'agricultural', 'forestry', 'emergency', 'psv', 'customers', 'private', 'delivery', 'destination'
    },

    restricted_access_tag_list = Set {
      'private', 'delivery', 'destination', 'customers'
    },

    access_tags_hierarchy = Sequence {
      'motorcar', 'motor_vehicle', 'vehicle', 'access'
    },

    service_access_tag_blacklist = Set { 'parking_aisle', 'drive-through', 'driveway' },

    barrier_whitelist = Set {
      'cattle_grid', 'border_control', 'toll_booth', 'sally_port', 'gate', 'lift_gate', 'no', 'entrance'
    },

    speeds = Sequence {
      highway = {
        motorway        = 80,
        motorway_link   = 45,
        trunk           = 65,
        trunk_link      = 40,
        primary         = 50,
        primary_link    = 35,
        secondary       = 40,
        secondary_link  = 30,
        tertiary        = 35,
        tertiary_link   = 25,
        unclassified    = 28,
        residential     = 25,
        living_street   = 15,
        service         = 15,
      }
    },

    service_penalties = {
      alley = 0.5,
      parking = 0.5,
      parking_aisle = 0.5,
      driveway = 0.5,
    },
  }
end

function process_node(profile, node, result, relations)
  local access = find_access_tag(node, profile.access_tags_hierarchy)
  if access and profile.access_tag_blacklist[access] then
    result.barrier = true
  else
    local barrier = node:get_value_by_key('barrier')
    if barrier and not profile.barrier_whitelist[barrier] then
      result.barrier = true
    end
  end
  if node:get_value_by_key('highway') == 'traffic_signals' then
    result.traffic_lights = true
  end
end

function process_way(profile, way, result, relations)
  local highway = way:get_value_by_key('highway')
  if not highway then return end

  local speed = profile.speeds.highway[highway]
  if not speed then return end

  local access = find_access_tag(way, profile.access_tags_hierarchy)
  if access and profile.access_tag_blacklist[access] then
    return
  end

  local oneway = way:get_value_by_key('oneway')
  result.forward_mode = mode.driving
  result.backward_mode = mode.driving

  if oneway == 'yes' or oneway == 'true' or oneway == '1' or highway == 'motorway' then
    result.backward_mode = mode.inaccessible
  elseif oneway == '-1' or oneway == 'reverse' then
    result.forward_mode = mode.inaccessible
  end

  -- Realistic road speeds are preserved for accurate ETA duration:
  result.forward_speed = speed
  result.backward_speed = speed

  -- OSRM calculates edge weight = edge_length_meters / rate.
  -- Setting rate = 1.0 makes edge weight directly proportional to road distance (meters),
  -- guaranteeing shortest road-distance routing instead of fastest-time routing.
  if result.forward_mode ~= mode.inaccessible then
    result.forward_rate = 1.0
  end
  if result.backward_mode ~= mode.inaccessible then
    result.backward_rate = 1.0
  end

  local name = way:get_value_by_key('name')
  if name then
    result.name = name
  end
end

function process_turn(profile, turn)
  -- Keep turn weight minimal so pure road distance dominates path selection,
  -- while lightly discouraging illegal/unnecessary U-turns.
  if turn.is_u_turn then
    turn.weight = profile.properties.u_turn_penalty
    turn.duration = 20
  else
    turn.weight = 0.5
    turn.duration = turn.has_traffic_light and profile.traffic_light_penalty or 0
  end
end

return {
  setup = setup,
  process_node = process_node,
  process_way = process_way,
  process_turn = process_turn
}
